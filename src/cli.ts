#!/usr/bin/env node
import { Command } from "commander";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { dispatchWorker, type Harness } from "./dispatch.js";
import { GhClient } from "./github.js";
import { FlowManager } from "./manager.js";
import { workflows } from "./workflows.js";

const program = new Command();
program
  .name("agent-flow")
  .description("Portable, resilient LLM coding workflows")
  .version("0.1.0");

program
  .command("workflows")
  .description("List built-in workflows")
  .action(() => {
    for (const workflow of workflows) {
      console.log(`${workflow.id}@${workflow.version}\t${workflow.name}`);
    }
  });

program
  .command("start")
  .description("Start a workflow run for a scoped GitHub issue")
  .requiredOption("--issue <number>", "GitHub issue number")
  .requiredOption("--workflow <id>", "Built-in workflow ID")
  .action(async (options: { issue: string; workflow: string }) => {
    const state = await manager().start(parseIssue(options.issue), options.workflow);
    printState(state);
  });

program
  .command("status")
  .description("Show the durable state of a workflow run")
  .requiredOption("--issue <number>", "GitHub issue number")
  .action(async (options: { issue: string }) => {
    printState(await manager().status(parseIssue(options.issue)));
  });

program
  .command("assign")
  .description("Render a bounded assignment packet for the current stage")
  .requiredOption("--issue <number>", "GitHub issue number")
  .option("--output <file>", "Write the assignment to a file")
  .action(async (options: { issue: string; output?: string }) => {
    const assignment = await manager().assignment(parseIssue(options.issue));
    if (options.output) {
      const output = resolve(options.output);
      await writeFile(output, assignment);
      console.log(output);
      return;
    }
    console.log(assignment);
  });

program
  .command("dispatch")
  .description("Dispatch the current assignment through a supported harness adapter")
  .requiredOption("--issue <number>", "GitHub issue number")
  .requiredOption("--harness <name>", "opencode or gemini")
  .action(async (options: { issue: string; harness: string }) => {
    const issue = parseIssue(options.issue);
    const harness = parseHarness(options.harness);
    const current = await manager().status(issue);
    const assignment = await manager().assignment(issue);
    try {
      const result = await dispatchWorker({ harness, worktree: current.worktree, assignment });
      const latest = await manager().status(issue);
      if (latest.checkpointCount === current.checkpointCount) {
        await manager().interrupt(
          issue,
          `${harness} exited with code ${result.exitCode ?? "unknown"} before a checkpoint was confirmed. ${result.stderr.slice(0, 1000)}`,
        );
        process.exitCode = 1;
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      await manager().interrupt(issue, `${harness} could not dispatch the worker: ${detail}`);
      process.exitCode = 1;
    }
  });

program
  .command("checkpoint")
  .description("Validate a worker result and record its checkpoint")
  .requiredOption("--issue <number>", "GitHub issue number")
  .requiredOption("--file <path>", "JSON or YAML checkpoint result")
  .action(async (options: { issue: string; file: string }) => {
    printState(await manager().checkpoint(parseIssue(options.issue), resolve(options.file)));
  });

program
  .command("respond")
  .description("Record a durable approval, answer, redirect, cancellation, or retry")
  .requiredOption("--issue <number>", "GitHub issue number")
  .requiredOption("--kind <kind>", "approve, answer, redirect, cancel, or retry")
  .requiredOption("--message <text>", "Response text or redirect stage ID")
  .action(async (options: { issue: string; kind: string; message: string }) => {
    printState(await manager().respond(parseIssue(options.issue), options.kind, options.message));
  });

program
  .command("resume-feedback")
  .description("Resume Copilot feedback handling after new PR comments arrive")
  .requiredOption("--issue <number>", "GitHub issue number")
  .action(async (options: { issue: string }) => {
    printState(await manager().resumeFeedback(parseIssue(options.issue)));
  });

function manager(): FlowManager {
  return new FlowManager(new GhClient(), process.cwd());
}

function parseIssue(value: string): number {
  const issue = Number(value);
  if (!Number.isSafeInteger(issue) || issue < 1) {
    throw new Error(`Invalid issue number: ${value}`);
  }
  return issue;
}

function parseHarness(value: string): Harness {
  if (value === "opencode" || value === "gemini") {
    return value;
  }
  throw new Error(`Unsupported harness: ${value}. Supported harnesses: opencode, gemini.`);
}

function printState(state: unknown): void {
  console.log(JSON.stringify(state, null, 2));
}

program.parseAsync().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
