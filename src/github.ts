import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type IssueComment = {
  id: number;
  body: string;
  createdAt: string;
};

export interface GitHubClient {
  getRepository(cwd: string): Promise<string>;
  getIssue(issue: number, cwd: string): Promise<{ number: number; title: string; body: string }>;
  listComments(issue: number, cwd: string): Promise<IssueComment[]>;
  createComment(issue: number, body: string, cwd: string): Promise<number>;
  editComment(commentId: number, body: string, cwd: string): Promise<void>;
  listLabels(issue: number, cwd: string): Promise<string[]>;
  ensureLabel(label: string, cwd: string): Promise<void>;
  replaceLabels(issue: number, labels: string[], cwd: string): Promise<void>;
}

export class GhClient implements GitHubClient {
  async getRepository(cwd: string): Promise<string> {
    const { stdout } = await this.run(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"], cwd);
    return stdout.trim();
  }

  async getIssue(issue: number, cwd: string): Promise<{ number: number; title: string; body: string }> {
    const { stdout } = await this.run(
      ["issue", "view", String(issue), "--json", "number,title,body"],
      cwd,
    );
    return JSON.parse(stdout) as { number: number; title: string; body: string };
  }

  async listComments(issue: number, cwd: string): Promise<IssueComment[]> {
    const { stdout } = await this.run(
      [
        "api",
        `repos/{owner}/{repo}/issues/${issue}/comments`,
        "--paginate",
        "--jq",
        ".[] | {id, body, createdAt: .created_at} | @json",
      ],
      cwd,
    );
    return stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as IssueComment);
  }

  async createComment(issue: number, body: string, cwd: string): Promise<number> {
    const { stdout } = await this.runJson(
      ["api", `repos/{owner}/{repo}/issues/${issue}/comments`, "-X", "POST"],
      cwd,
      { body },
    );
    return (JSON.parse(stdout) as { id: number }).id;
  }

  async editComment(commentId: number, body: string, cwd: string): Promise<void> {
    await this.runJson(
      ["api", `repos/{owner}/{repo}/issues/comments/${commentId}`, "-X", "PATCH"],
      cwd,
      { body },
    );
  }

  async listLabels(issue: number, cwd: string): Promise<string[]> {
    const { stdout } = await this.run(
      ["issue", "view", String(issue), "--json", "labels", "--jq", ".labels[].name"],
      cwd,
    );
    return stdout.trim().split("\n").filter(Boolean);
  }

  async ensureLabel(label: string, cwd: string): Promise<void> {
    await this.run(["label", "create", label, "--color", "8250df", "--force"], cwd);
  }

  async replaceLabels(issue: number, labels: string[], cwd: string): Promise<void> {
    await this.run(
      [
        "api",
        `repos/{owner}/{repo}/issues/${issue}/labels`,
        "-X",
        "PUT",
        ...labels.flatMap((label) => ["-f", `labels[]=${label}`]),
      ],
      cwd,
    );
  }

  private async run(args: string[], cwd: string): Promise<{ stdout: string }> {
    try {
      const { stdout } = await execFileAsync("gh", args, {
        cwd,
        maxBuffer: 10 * 1024 * 1024,
      });
      return { stdout };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`GitHub CLI command failed: gh ${args.join(" ")}\n${detail}`);
    }
  }

  private async runJson(
    args: string[],
    cwd: string,
    payload: Record<string, unknown>,
  ): Promise<{ stdout: string }> {
    const directory = await mkdtemp(join(tmpdir(), "agent-flow-gh-"));
    const input = join(directory, "request.json");
    try {
      await writeFile(input, JSON.stringify(payload));
      return await this.run([...args, "--input", input], cwd);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  }
}
