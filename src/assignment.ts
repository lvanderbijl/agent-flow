import type { RunState, Stage, Workflow } from "./domain.js";

export function renderAssignment(
  state: RunState,
  workflow: Workflow,
  stage: Stage,
  issue: { number: number; title: string; body: string },
  profile: string,
): string {
  return `# Agent Flow Assignment

You are assigned the **${stage.name}** stage of the **${workflow.name}** workflow.

## Work Item

GitHub issue #${issue.number}: ${issue.title}

${issue.body || "No issue body was provided."}

## Run Context

- Workflow: ${workflow.id}@${workflow.version}
- Stage: ${stage.id}
- Worktree: ${state.worktree}
- Branch: ${state.branch}

Work only in the assigned worktree. Do not switch branches, use another checkout, or work outside issue #${issue.number}.

## Agent Profile

${profile}

## Stage Contract

This stage uses the ${stage.agent} profile. Its normal completion target is ${stage.complete ?? "none"}. A rework outcome may target only: ${stage.rework.length ? stage.rework.join(", ") : "none"}.

## Required Checkpoint

Before ending, write a JSON or YAML checkpoint result file and submit it with:

agent-flow checkpoint --issue ${issue.number} --file <result-file>

Use exactly one outcome: complete, rework, blocked, or failed. The CLI validates the result and writes the GitHub ledger. Do not edit Agent Flow ledger comments or labels directly.
`;
}
