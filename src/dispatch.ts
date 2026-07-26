import { spawn } from "node:child_process";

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
  const command = request.harness === "opencode" ? "opencode" : "gemini";
  const args =
    request.harness === "opencode"
      ? ["run", "--format", "json", "--dir", request.worktree, request.assignment]
      : ["--prompt", request.assignment, "--output-format", "json"];

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: request.worktree,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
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
  });
}
