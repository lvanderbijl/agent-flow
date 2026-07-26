import { execFile } from "node:child_process";
import { access, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type WorktreeLease = {
  path: string;
  branch: string;
  revision: string;
};

export async function leaseWorktree(
  cwd: string,
  repository: string,
  issue: number,
  workflow: string,
): Promise<WorktreeLease> {
  const branch = `agent-flow/${issue}-${workflow}`;
  const [owner, name] = repository.split("/");
  const path = join(homedir(), ".cache", "agent-flow", "worktrees", owner, name, String(issue));

  try {
    await access(path);
    return { path, branch, revision: await currentRevision(path) };
  } catch {
    await mkdir(join(homedir(), ".cache", "agent-flow", "worktrees", owner, name), {
      recursive: true,
    });
  }

  const existingBranches = await runGit(["branch", "--list", branch], cwd);
  const args = existingBranches.trim()
    ? ["worktree", "add", path, branch]
    : ["worktree", "add", "-b", branch, path, "HEAD"];
  await runGit(args, cwd);
  await pushBranch(path, branch);
  return { path, branch, revision: await currentRevision(path) };
}

export async function makeWorktreeDurable(path: string, branch: string): Promise<string> {
  const changes = await runGit(["status", "--porcelain"], path);
  if (changes.trim()) {
    throw new Error(
      `Run worktree has uncommitted changes. Commit scoped work before checkpointing:\n${changes}`,
    );
  }
  await pushBranch(path, branch);
  return currentRevision(path);
}

async function currentRevision(path: string): Promise<string> {
  return (await runGit(["rev-parse", "HEAD"], path)).trim();
}

async function pushBranch(path: string, branch: string): Promise<void> {
  await runGit(["push", "--set-upstream", "origin", branch], path);
}

async function runGit(args: string[], cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Git command failed: git ${args.join(" ")}\n${detail}`);
  }
}
