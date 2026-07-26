import { z } from "zod";

export const stageOutcomeSchema = z.enum([
  "complete",
  "rework",
  "blocked",
  "failed",
]);
export type StageOutcome = z.infer<typeof stageOutcomeSchema>;

export const approvalPolicySchema = z.enum(["automatic", "user"]);
export type ApprovalPolicy = z.infer<typeof approvalPolicySchema>;

export const stageSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  name: z.string(),
  agent: z.string(),
  approval: approvalPolicySchema,
  complete: z.string().optional(),
  rework: z.array(z.string()).default([]),
});
export type Stage = z.infer<typeof stageSchema>;

export const workflowSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  version: z.string(),
  name: z.string(),
  description: z.string(),
  startsAt: z.string(),
  stages: z.array(stageSchema).min(1),
});
export type Workflow = z.infer<typeof workflowSchema>;

export const evidenceSchema = z.object({
  name: z.string().min(1),
  value: z.string().min(1),
});
export type Evidence = z.infer<typeof evidenceSchema>;

export const checkpointResultSchema = z.object({
  outcome: stageOutcomeSchema,
  summary: z.string().min(1),
  evidence: z.array(evidenceSchema).default([]),
  findings: z.array(z.string().min(1)).default([]),
  requestedTransition: z.string().optional(),
  question: z.string().optional(),
});
export type CheckpointResult = z.infer<typeof checkpointResultSchema>;

export const runStatusSchema = z.enum([
  "running",
  "waiting-for-approval",
  "blocked",
  "interrupted",
  "waiting-for-merge",
  "completed",
  "cancelled",
  "failed",
]);
export type RunStatus = z.infer<typeof runStatusSchema>;

export const runStateSchema = z.object({
  format: z.literal("agent-flow/run-state@v1"),
  workflow: z.object({
    id: z.string(),
    version: z.string(),
  }),
  issue: z.number().int().positive(),
  repository: z.string().min(1),
  worktree: z.string().min(1),
  branch: z.string().min(1),
  revision: z.string().min(1),
  currentStage: z.string(),
  status: runStatusSchema,
  checkpointCount: z.number().int().nonnegative(),
  pending: z
    .object({
      kind: z.enum(["approval", "question", "interruption"]),
      message: z.string().min(1),
      transition: z.string().optional(),
    })
    .optional(),
});
export type RunState = z.infer<typeof runStateSchema>;

export const userResponseSchema = z.object({
  kind: z.enum(["approve", "answer", "redirect", "cancel", "retry"]),
  message: z.string().min(1),
});
export type UserResponse = z.infer<typeof userResponseSchema>;
