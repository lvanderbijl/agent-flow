import type { RunState } from "./domain.js";
import { runStateSchema } from "./domain.js";
import type { GitHubClient, IssueComment } from "./github.js";

const stateMarker = "<!-- agent-flow:run-state -->";
const checkpointMarker = "<!-- agent-flow:checkpoint -->";
const responseMarker = "<!-- agent-flow:user-response -->";
const eventMarker = "<!-- agent-flow:event -->";

type StateComment = {
  id: number;
  state: RunState;
};

export class RunLedger {
  constructor(
    private readonly github: GitHubClient,
    private readonly cwd: string,
  ) {}

  async load(issue: number): Promise<RunState | undefined> {
    const comments = await this.github.listComments(issue, this.cwd);
    return parseStateComment(comments)?.state;
  }

  async writeState(state: RunState): Promise<void> {
    const comments = await this.github.listComments(state.issue, this.cwd);
    const existing = parseStateComment(comments);
    const body = renderState(state);
    if (existing) {
      await this.github.editComment(existing.id, body, this.cwd);
    } else {
      await this.github.createComment(state.issue, body, this.cwd);
    }
    const existingLabels = await this.github.listLabels(state.issue, this.cwd);
    const statusLabels = labelsFor(state);
    await Promise.all(statusLabels.map((label) => this.github.ensureLabel(label, this.cwd)));
    const preservedLabels = existingLabels.filter(
      (label) => label !== "agent-flow" && !label.startsWith("agent-flow:"),
    );
    await this.github.replaceLabels(state.issue, [...preservedLabels, ...statusLabels], this.cwd);
  }

  async appendCheckpoint(
    issue: number,
    checkpoint: Record<string, unknown>,
    markdown: string,
  ): Promise<void> {
    await this.github.createComment(
      issue,
      `${checkpointMarker}\n${markdown}\n\n<details><summary>Agent Flow payload</summary>\n\n\`\`\`json\n${JSON.stringify(checkpoint, null, 2)}\n\`\`\`\n</details>`,
      this.cwd,
    );
  }

  async appendResponse(issue: number, response: Record<string, unknown>): Promise<void> {
    await this.github.createComment(
      issue,
      `${responseMarker}\n## Agent Flow User Response\n\n\`\`\`json\n${JSON.stringify(response, null, 2)}\n\`\`\``,
      this.cwd,
    );
  }

  async appendEvent(issue: number, event: Record<string, unknown>): Promise<void> {
    await this.github.createComment(
      issue,
      `${eventMarker}\n## Agent Flow Event\n\n\`\`\`json\n${JSON.stringify(event, null, 2)}\n\`\`\``,
      this.cwd,
    );
  }
}

function parseStateComment(comments: IssueComment[]): StateComment | undefined {
  const comment = comments.find((candidate) => candidate.body.startsWith(stateMarker));
  if (!comment) {
    return undefined;
  }

  const match = comment.body.match(/```json\n([\s\S]*?)\n```/);
  if (!match) {
    throw new Error("Agent Flow run-state comment has no JSON payload.");
  }

  return {
    id: comment.id,
    state: runStateSchema.parse(JSON.parse(match[1])),
  };
}

function renderState(state: RunState): string {
  const pending = state.pending ? `\n\n**Pending:** ${state.pending.message}` : "";
  return `${stateMarker}
## Agent Flow Run

**Workflow:** ${state.workflow.id}@${state.workflow.version}
**Stage:** ${state.currentStage}
**Status:** ${state.status}
**Worktree:** \`${state.worktree}\`
**Revision:** \`${state.revision}\`
**Checkpoints:** ${state.checkpointCount}${pending}

<details><summary>Agent Flow state</summary>

\`\`\`json
${JSON.stringify(state, null, 2)}
\`\`\`
</details>`;
}

function labelsFor(state: RunState): string[] {
  const labels = ["agent-flow", `agent-flow:${state.status}`, `agent-flow:stage:${state.currentStage}`];
  if (state.workflow.id === "work-definition") {
    labels.push("agent-flow:definition");
  }
  if (state.workflow.id === "work-implementation") {
    labels.push("agent-flow:implementation");
  }
  return labels;
}
