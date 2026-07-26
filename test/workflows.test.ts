import { describe, expect, it } from "vitest";
import { getWorkflow, validateTransition } from "../src/workflows.js";

describe("built-in workflows", () => {
  it("allows review and smoke-test rework only to implementation", () => {
    const workflow = getWorkflow("work-implementation");

    expect(() => validateTransition(workflow, "review", "rework", "implementation")).not.toThrow();
    expect(() => validateTransition(workflow, "smoke-test", "rework", "implementation")).not.toThrow();
    expect(() => validateTransition(workflow, "review", "rework", "pull-request")).toThrow(
      "cannot rework",
    );
  });

  it("requires approval only at the definition plan boundary", () => {
    const workflow = getWorkflow("work-definition");
    const policies = Object.fromEntries(workflow.stages.map((stage) => [stage.id, stage.approval]));

    expect(policies).toEqual({
      "requirements-analysis": "automatic",
      "work-plan": "user",
      "story-writing": "automatic",
    });
  });
});
