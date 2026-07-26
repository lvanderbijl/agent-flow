# Agent Flow

Agent Flow defines portable, resumable workflows that coordinate LLM harnesses through software-delivery work. It makes workflow progress, review, and quality gates visible to a single user.

## Language

**Workflow**:
A versioned graph of stages that governs one class of work. A workflow defines valid transitions, including loops, and the artifacts each stage must produce.
_Avoid_: Pipeline, process

**Workflow run**:
One execution of a workflow for a single GitHub issue. A run has durable state that lets a harness resume it after an interruption.
_Avoid_: Job, session

**Stage**:
One bounded unit of responsibility within a workflow, performed by one agent role. A stage consumes declared artifacts and emits a decision plus declared artifacts.
_Avoid_: Step, phase

**Agent**:
An instruction set for an LLM role that performs a stage. An agent is harness-independent and does not own workflow state.
_Avoid_: Worker, bot

**Harness**:
The interactive or automated LLM client that invokes an agent, such as OpenCode, Gemini CLI, or Claude Code. A harness executes work but is not the source of truth for a workflow run.
_Avoid_: Agent

**Work item**:
A GitHub issue that authorizes and scopes a workflow run. Except for repository bootstrap, every change and workflow run belongs to exactly one work item.
_Avoid_: Task, ticket

**Checkpoint**:
A durable, user-reviewable record of a completed stage, its artifacts, decision, and next allowed transitions. A checkpoint permits a workflow run to resume in another agent session or harness.
_Avoid_: Memory, handoff

**Transition**:
A declared move from one stage to another. A transition may advance the workflow or return it to an earlier stage for rework.
_Avoid_: Handoff

## Example Dialogue

> User: Run Work Implementation for issue #42.
>
> Harness: The Implementer completed its stage and recorded a checkpoint. The Reviewer returned the run to Implement with three findings.
>
> User: I have reviewed the checkpoint. Resume the run with the Implementer.
