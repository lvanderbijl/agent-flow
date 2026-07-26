import type { Stage, Workflow } from "./domain.js";

export const workflows: readonly Workflow[] = [
  {
    id: "work-definition",
    version: "1.0.0",
    name: "Work Definition",
    description:
      "Turn a scoped definition issue into implementation-ready story issues.",
    startsAt: "requirements-analysis",
    stages: [
      {
        id: "requirements-analysis",
        name: "Requirements Analysis",
        agent: "requirements-analyst",
        approval: "automatic",
        complete: "work-plan",
        rework: [],
      },
      {
        id: "work-plan",
        name: "Work Plan",
        agent: "work-planner",
        approval: "user",
        complete: "story-writing",
        rework: ["requirements-analysis"],
      },
      {
        id: "story-writing",
        name: "Story Writing",
        agent: "story-writer",
        approval: "automatic",
        complete: "completed",
        rework: ["requirements-analysis", "work-plan"],
      },
    ],
  },
  {
    id: "work-implementation",
    version: "1.0.0",
    name: "Work Implementation",
    description:
      "Implement a story, run review and smoke testing loops, create a pull request, and handle Copilot feedback.",
    startsAt: "implementation",
    stages: [
      {
        id: "implementation",
        name: "Implementation",
        agent: "implementer",
        approval: "automatic",
        complete: "review",
        rework: [],
      },
      {
        id: "review",
        name: "Review",
        agent: "reviewer",
        approval: "automatic",
        complete: "smoke-test",
        rework: ["implementation"],
      },
      {
        id: "smoke-test",
        name: "Smoke Test",
        agent: "smoke-tester",
        approval: "automatic",
        complete: "pull-request",
        rework: ["implementation"],
      },
      {
        id: "pull-request",
        name: "Pull Request",
        agent: "pull-request-creator",
        approval: "automatic",
        complete: "copilot-feedback",
        rework: ["implementation"],
      },
      {
        id: "copilot-feedback",
        name: "Copilot Feedback",
        agent: "copilot-feedback-handler",
        approval: "automatic",
        complete: "waiting-for-merge",
        rework: ["implementation"],
      },
    ],
  },
];

export function getWorkflow(id: string): Workflow {
  const workflow = workflows.find((candidate) => candidate.id === id);
  if (!workflow) {
    throw new Error(`Unknown workflow: ${id}`);
  }
  return workflow;
}

export function getStage(workflow: Workflow, id: string): Stage {
  const stage = workflow.stages.find((candidate) => candidate.id === id);
  if (!stage) {
    throw new Error(`Workflow ${workflow.id} has no stage: ${id}`);
  }
  return stage;
}

export function isTerminalTransition(transition: string): boolean {
  return transition === "completed" || transition === "waiting-for-merge";
}

export function validateTransition(
  workflow: Workflow,
  stageId: string,
  outcome: "complete" | "rework",
  transition: string,
): void {
  const stage = getStage(workflow, stageId);
  const permitted =
    outcome === "complete" ? stage.complete === transition : stage.rework.includes(transition);

  if (!permitted) {
    throw new Error(
      `Stage ${stageId} cannot ${outcome} to ${transition} in workflow ${workflow.id}.`,
    );
  }
}
