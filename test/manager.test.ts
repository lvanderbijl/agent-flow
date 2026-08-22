import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { GitHubClient, IssueComment } from "../src/github.js";
import { FlowManager } from "../src/manager.js";

class FakeGitHubClient implements GitHubClient {
  comments: IssueComment[] = [];
  labels: string[] = [];
  events: string[] = [];
  private nextId = 1;

  async getRepository(): Promise<string> {
    return "example/target";
  }

  async getIssue(issue: number): Promise<{ number: number; title: string; body: string }> {
    return { number: issue, title: "Story", body: "As a user, I need a feature." };
  }

  async listComments(): Promise<IssueComment[]> {
    return this.comments;
  }

  async createComment(_issue: number, body: string): Promise<number> {
    const id = this.nextId++;
    this.comments.push({ id, body, createdAt: new Date().toISOString() });
    this.events.push("create-comment");
    return id;
  }

  async editComment(commentId: number, body: string): Promise<void> {
    const comment = this.comments.find((candidate) => candidate.id === commentId);
    if (!comment) throw new Error("Unknown comment");
    comment.body = body;
    this.events.push("edit-comment");
  }

  async listLabels(): Promise<string[]> {
    return this.labels;
  }

  async ensureLabel(): Promise<void> {}

  async replaceLabels(_issue: number, labels: string[]): Promise<void> {
    this.labels = labels;
  }
}

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function writeResult(result: Record<string, unknown>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "agent-flow-test-"));
  temporaryDirectories.push(directory);
  const file = join(directory, "result.json");
  await writeFile(file, JSON.stringify(result));
  return file;
}

async function seedRun(client: FakeGitHubClient, stage: string, status = "running"): Promise<void> {
  await client.createComment(
    42,
    `<!-- agent-flow:run-state -->\n\`\`\`json\n${JSON.stringify({
      format: "agent-flow/run-state@v1",
      workflow: { id: "work-implementation", version: "1.0.0" },
      issue: 42,
      repository: "example/target",
      worktree: "/tmp/worktree",
      branch: "agent-flow/42-work-implementation",
      revision: "a".repeat(40),
      currentStage: stage,
      status,
      checkpointCount: 0,
    })}\n\`\`\``,
  );
}

describe("FlowManager checkpoint handling", () => {
  it("loops review rework back to implementation", async () => {
    const client = new FakeGitHubClient();
    await seedRun(client, "review");
    const result = await writeResult({
      outcome: "rework",
      summary: "Missing null handling.",
      findings: ["src/service.ts:21 does not handle absent users."],
      requestedTransition: "implementation",
    });

    const state = await managerFor(client).checkpoint(42, result);

    expect(state.currentStage).toBe("implementation");
    expect(state.status).toBe("running");
    expect(client.labels).toContain("agent-flow:stage:implementation");
    expect(client.comments).toHaveLength(2);
    expect(client.events.slice(-2)).toEqual(["edit-comment", "create-comment"]);
  });

  it("waits for user approval after a work plan", async () => {
    const client = new FakeGitHubClient();
    await client.createComment(
      7,
      `<!-- agent-flow:run-state -->\n\`\`\`json\n${JSON.stringify({
        format: "agent-flow/run-state@v1",
        workflow: { id: "work-definition", version: "1.0.0" },
        issue: 7,
        repository: "example/target",
        worktree: "/tmp/worktree",
        branch: "agent-flow/7-work-definition",
        revision: "a".repeat(40),
        currentStage: "work-plan",
        status: "running",
        checkpointCount: 0,
      })}\n\`\`\``,
    );
    const result = await writeResult({
      outcome: "complete",
      summary: "Two independently shippable stories are ready.",
      requestedTransition: "story-writing",
    });
    const manager = managerFor(client);

    const pending = await manager.checkpoint(7, result);
    const resumed = await manager.respond(7, "approve", "Scope and story split approved.");

    expect(pending.status).toBe("waiting-for-approval");
    expect(resumed).toMatchObject({ currentStage: "story-writing", status: "running" });
  });

  it("requires a question when a worker blocks", async () => {
    const client = new FakeGitHubClient();
    await seedRun(client, "implementation");
    const result = await writeResult({ outcome: "blocked", summary: "Need authorization rule." });

    await expect(managerFor(client).checkpoint(42, result)).rejects.toThrow(
      "requires a question",
    );
  });

  it("requires an answer to resume a blocked run", async () => {
    const client = new FakeGitHubClient();
    await seedRun(client, "implementation", "blocked");
    const stateComment = client.comments[0];
    stateComment.body = stateComment.body.replace(
      '"checkpointCount":0',
      '"checkpointCount":0,"pending":{"kind":"question","message":"Which role may edit this?"}',
    );
    const manager = managerFor(client);

    await expect(manager.respond(42, "approve", "Proceed.")).rejects.toThrow(
      "pending question requires answer",
    );

    const resumed = await manager.respond(42, "answer", "Only administrators may edit this.");
    expect(resumed).toMatchObject({ currentStage: "implementation", status: "running" });
  });

  it("allows redirects only along declared workflow edges", async () => {
    const client = new FakeGitHubClient();
    await seedRun(client, "review", "blocked");
    const stateComment = client.comments[0];
    stateComment.body = stateComment.body.replace(
      '"checkpointCount":0',
      '"checkpointCount":0,"pending":{"kind":"question","message":"Where should this continue?"}',
    );
    const manager = managerFor(client);

    await expect(manager.respond(42, "redirect", "pull-request")).rejects.toThrow(
      "cannot redirect to pull-request",
    );

    const resumed = await manager.respond(42, "redirect", "implementation");
    expect(resumed).toMatchObject({ currentStage: "implementation", status: "running" });
  });

  it("allows redirects along declared terminal edges", async () => {
    const client = new FakeGitHubClient();
    await seedRun(client, "copilot-feedback", "interrupted");
    const stateComment = client.comments[0];
    stateComment.body = stateComment.body.replace(
      '"checkpointCount":0',
      '"checkpointCount":0,"pending":{"kind":"interruption","message":"Worker stopped."}',
    );

    const resumed = await managerFor(client).respond(42, "redirect", "waiting-for-merge");

    expect(resumed).toMatchObject({ currentStage: "waiting-for-merge", status: "waiting-for-merge" });
  });

  it("preserves unrelated labels and can resume feedback", async () => {
    const client = new FakeGitHubClient();
    client.labels = ["bug", "agent-flow", "agent-flow:waiting-for-merge"];
    await seedRun(client, "waiting-for-merge", "waiting-for-merge");
    const state = await managerFor(client).resumeFeedback(42);

    expect(state).toMatchObject({ currentStage: "copilot-feedback", status: "running" });
    expect(client.labels).toContain("bug");
    expect(client.labels).toContain("agent-flow:stage:copilot-feedback");
    expect(client.labels).not.toContain("agent-flow:waiting-for-merge");
    expect(client.comments.at(-1)?.body.startsWith("<!-- agent-flow:event -->")).toBe(true);
    expect(client.comments.at(-1)?.body).not.toContain("Agent Flow User Response");
  });
});

function managerFor(client: FakeGitHubClient): FlowManager {
  return new FlowManager(client, process.cwd(), async () => "b".repeat(40));
}
