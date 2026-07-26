import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type Harness = "opencode" | "gemini";

export type DispatchRequest = {
  harness: Harness;
  worktree: string;
  assignment: string;
};

export type DispatchResult = {
  exitCode: number | null;
  stdout: string;
  stderr: string;
};

export async function dispatchWorker(request: DispatchRequest): Promise<DispatchResult> {
  if (request.harness === "gemini") {
    return runProcess(
      "gemini",
      [
        "--prompt",
        "Read and follow the Agent Flow assignment packet provided on standard input.",
        "--output-format",
        "json",
      ],
      request.worktree,
      request.assignment,
    );
  }

  const directory = await mkdtemp(join(tmpdir(), "agent-flow-assignment-"));
  const packet = join(directory, "assignment.md");
  try {
    await writeFile(packet, request.assignment);
    return await runProcess(
      "opencode",
      [
        "run",
        "--format",
        "json",
        "--dir",
        request.worktree,
        "--file",
        packet,
        "Read and follow the attached Agent Flow assignment packet.",
      ],
      request.worktree,
    );
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

function runProcess(
  command: string,
  args: string[],
  worktree: string,
  input?: string,
): Promise<DispatchResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: worktree,
      shell: false,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    if (!child.stdout || !child.stderr || (input !== undefined && !child.stdin)) {
      child.kill();
      reject(new Error(`Could not establish standard streams for ${command}.`));
      return;
    }
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (exitCode) => resolve({ exitCode, stdout, stderr }));
    if (input !== undefined) {
      child.stdin!.end(input);
    }
  });
}
