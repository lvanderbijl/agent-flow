import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export async function loadAgentProfile(name: string): Promise<string> {
  const path = fileURLToPath(new URL(`../agents/${name}.md`, import.meta.url));
  try {
    return await readFile(path, "utf8");
  } catch {
    throw new Error(`Unknown agent profile: ${name}`);
  }
}
