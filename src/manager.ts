import { readFile } from "node:fs/promises";
import { parse as parseYaml } from "yaml";
import { loadAgentProfile } from "./agents.js";
import { renderAssignment } from "./assignment.js";
import { checkpointResultSchema, type CheckpointResult, type RunState, userResponseSchema } from "./domain.js";
import type { GitHubClient } from "./github.js";
import { RunLedger } from "./ledger.js";
import { leaseWorktree, makeWorktreeDurable } from "./worktree.js";
import { getStage, getWorkflow, isTerminalTransition, validateTransition } from "./workflows.js";

export class FlowManager {
  private readonly ledger: RunLedger;

  constructor(
    private readonly github: GitHubClient,
    private readonly cwd: string,
    private readonly makeDurable: typeof makeWorktreeDurable = makeWorktreeDurable,
  ) {
    this.ledger = new RunLedger(github, cwd);
  }

  async start(issue: number, workflowId: string): Promise<RunState> {
    const current = await this.ledger.load(issue);
    if (current) {
      throw new Error(`Issue #${issue} already has an Agent Flow run. Use status or respond.`);
    }

    const workflow = getWorkflow(workflowId);
    const repository = await this.github.getRepository(this.cwd);
    await this.github.getIssue(issue, this.cwd);
    const lease = await leaseWorktree(this.cwd, repository, issue, workflow.id);
    const state: RunState = {
      format: "agent-flow/run-state@v1",
      workflow: { id: workflow.id, version: workflow.version },
      issue,
      repository,
      worktree: lease.path,
      branch: lease.branch,
      revision: lease.revision,
      currentStage: workflow.startsAt,
      status: "running",
      checkpointCount: 0,
    };
    await this.ledger.writeState(state);
    return state;
  }

  async status(issue: number): Promise<RunState> {
    const state = await this.ledger.load(issue);
    if (!state) {
      throw new Error(`Issue #${issue} has no Agent Flow run.`);
    }
    return state;
  }

  async assignment(issue: number): Promise<string> {
    const state = await this.status(issue);
    if (state.status !== "running") {
      throw new Error(`Issue #${issue} is ${state.status}; resolve its pending state before assigning work.`);
    }
    const workflow = getWorkflow(state.workflow.id);
    const stage = getStage(workflow, state.currentStage);
    const [workItem, profile] = await Promise.all([
      this.github.getIssue(issue, this.cwd),
      loadAgentProfile(stage.agent),
    ]);
    return renderAssignment(state, workflow, stage, workItem, profile);
  }

  async checkpoint(issue: number, file: string): Promise<RunState> {
    const state = await this.status(issue);
    if (state.status !== "running") {
      throw new Error(`Issue #${issue} is ${state.status}; it cannot accept a checkpoint.`);
    }
    const result = await readCheckpoint(file);
    const workflow = getWorkflow(state.workflow.id);
    const stage = getStage(workflow, state.currentStage);
    const revision = await this.makeDurable(state.worktree, state.branch);
    const next = transitionState(
      { ...state, revision },
      workflow.id,
      stage.id,
      stage.approval,
      result,
    );

    await this.ledger.writeState(next);
    await this.ledger.appendCheckpoint(
      issue,
      {
        format: "agent-flow/checkpoint@v1",
        workflow: state.workflow,
        stage: stage.id,
        revision,
        result,
      },
      renderCheckpoint(stage.name, result),
    );
    return next;
  }

  async respond(issue: number, kind: string, message: string): Promise<RunState> {
    const response = userResponseSchema.parse({ kind, message });
    const state = await this.status(issue);
    if (!state.pending) {
      throw new Error(`Issue #${issue} has no pending Agent Flow decision.`);
    }
    if (response.kind === "cancel") {
      const next = { ...state, status: "cancelled" as const, pending: undefined };
      await this.ledger.writeState(next);
      await this.ledger.appendResponse(issue, response);
      return next;
    }
    if (state.pending.kind === "approval" && response.kind !== "approve" && response.kind !== "redirect") {
      throw new Error("A pending approval requires approve, redirect, or cancel.");
    }
    if (state.pending.kind === "interruption" && response.kind !== "retry" && response.kind !== "redirect") {
      throw new Error("An interruption requires retry, redirect, or cancel.");
    }
    if (state.pending.kind === "question" && response.kind !== "answer" && response.kind !== "redirect") {
      throw new Error("A pending question requires answer, redirect, or cancel.");
    }

    const workflow = getWorkflow(state.workflow.id);
    const nextStage = response.kind === "redirect" ? response.message : state.pending.transition ?? state.currentStage;
    if (response.kind === "redirect") {
      const currentStage = getStage(workflow, state.currentStage);
      const permitted =
        nextStage === currentStage.id ||
        nextStage === currentStage.complete ||
        currentStage.rework.includes(nextStage);
      if (!permitted) {
        throw new Error(`Stage ${currentStage.id} cannot redirect to ${nextStage} in workflow ${workflow.id}.`);
      }
    }
    if (!isTerminalTransition(nextStage)) {
      getStage(workflow, nextStage);
    }
    const next = {
      ...state,
      currentStage: nextStage,
      status: isTerminalTransition(nextStage)
        ? nextStage === "waiting-for-merge" ? "waiting-for-merge" as const : "completed" as const
        : "running" as const,
      pending: undefined,
    };
    await this.ledger.writeState(next);
    await this.ledger.appendResponse(issue, response);
    return next;
  }

  async resumeFeedback(issue: number): Promise<RunState> {
    const state = await this.status(issue);
    if (state.status !== "waiting-for-merge") {
      throw new Error(`Issue #${issue} is ${state.status}; only waiting-for-merge runs can resume feedback.`);
    }
    const workflow = getWorkflow(state.workflow.id);
    getStage(workflow, "copilot-feedback");
    const next = {
      ...state,
      currentStage: "copilot-feedback",
      status: "running" as const,
      pending: undefined,
    };
    await this.ledger.writeState(next);
    await this.ledger.appendEvent(issue, {
      kind: "resume-feedback",
      message: "Resumed Copilot feedback processing for newly available comments.",
    });
    return next;
  }

  async interrupt(issue: number, detail: string): Promise<RunState> {
    const state = await this.status(issue);
    const next = {
      ...state,
      status: "interrupted" as const,
      pending: {
        kind: "interruption" as const,
        message: detail,
      },
    };
    await this.ledger.writeState(next);
    await this.ledger.appendCheckpoint(
      issue,
      {
        format: "agent-flow/interruption@v1",
        workflow: state.workflow,
        stage: state.currentStage,
        detail,
      },
      `## Agent Flow Worker Interrupted\n\n${detail}\n\nThe run worktree was preserved: \`${state.worktree}\`.`,
    );
    return next;
  }
}

async function readCheckpoint(file: string): Promise<CheckpointResult> {
  const source = await readFile(file, "utf8");
  const parsed = file.endsWith(".yaml") || file.endsWith(".yml") ? parseYaml(source) : JSON.parse(source);
  return checkpointResultSchema.parse(parsed);
}

function transitionState(
  state: RunState,
  workflowId: string,
  stageId: string,
  approval: "automatic" | "user",
  result: CheckpointResult,
): RunState {
  const base = { ...state, checkpointCount: state.checkpointCount + 1, pending: undefined };
  if (result.outcome === "blocked") {
    if (!result.question) {
      throw new Error("A blocked checkpoint requires a question.");
    }
    return {
      ...base,
      status: "blocked",
      pending: { kind: "question", message: result.question },
    };
  }
  if (result.outcome === "failed") {
    return {
      ...base,
      status: "failed",
      pending: { kind: "question", message: result.question ?? "Worker failed. Inspect and redirect or cancel." },
    };
  }
  if (!result.requestedTransition) {
    throw new Error(`${result.outcome} checkpoints require requestedTransition.`);
  }

  const workflow = getWorkflow(workflowId);
  validateTransition(workflow, stageId, result.outcome, result.requestedTransition);
  if (isTerminalTransition(result.requestedTransition)) {
    return {
      ...base,
      currentStage: result.requestedTransition,
      status: result.requestedTransition === "waiting-for-merge" ? "waiting-for-merge" : "completed",
    };
  }
  if (result.outcome === "complete" && approval === "user") {
    return {
      ...base,
      status: "waiting-for-approval",
      pending: {
        kind: "approval",
        message: `Approve transition from ${stageId} to ${result.requestedTransition}.`,
        transition: result.requestedTransition,
      },
    };
  }
  return { ...base, currentStage: result.requestedTransition, status: "running" };
}

function renderCheckpoint(stageName: string, result: CheckpointResult): string {
  const evidence = result.evidence.length
    ? `\n\n## Evidence\n\n${result.evidence.map((item) => `- **${item.name}:** ${item.value}`).join("\n")}`
    : "";
  const findings = result.findings.length
    ? `\n\n## Findings\n\n${result.findings.map((finding) => `- ${finding}`).join("\n")}`
    : "";
  const question = result.question ? `\n\n## Question\n\n${result.question}` : "";
  const transition = result.requestedTransition
    ? `\n\n**Requested transition:** \`${result.requestedTransition}\``
    : "";
  return `## Agent Flow Checkpoint: ${stageName}\n\n**Outcome:** \`${result.outcome}\`\n\n${result.summary}${transition}${evidence}${findings}${question}`;
}
