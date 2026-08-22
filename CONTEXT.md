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

**Flow Manager**:
The coordinating agent for a workflow run. It reads the run ledger, selects only allowed transitions, assigns workers, validates checkpoints, and applies approval policy; it is replaceable and never the source of workflow state.
_Avoid_: Mayor, orchestrator session

**Worker**:
An agent session assigned one bounded stage by the Flow Manager. A worker consumes an assignment packet and produces one validated checkpoint.
_Avoid_: Flow Manager, subagent

**Agent profile**:
The versioned, harness-neutral instructions and result contract for a worker role. A workflow stage assigns exactly one agent profile and can constrain it with stage-specific instructions.
_Avoid_: Chat history, harness prompt

**Harness**:
The interactive or automated LLM client that invokes an agent, such as OpenCode, Gemini CLI, or Claude Code. A harness executes work but is not the source of truth for a workflow run.
_Avoid_: Agent

**Harness adapter**:
The CLI integration that dispatches a worker through a specific harness and collects its standardized result. An adapter can use native subagents where supported without changing workflow semantics.
_Avoid_: Workflow

**Assignment packet**:
A bounded, generated context package for one worker containing the work item, stage instructions, required inputs, acceptance criteria, and expected checkpoint format.
_Avoid_: Entire conversation, prompt history

**Run worktree**:
A clean, CLI-leased Git worktree on the work item's branch where workers perform a workflow run. Sequential workers share the run worktree; unrelated user changes never enter it; checkpoints require it to be committed and pushed.
_Avoid_: Current checkout, shared workspace

**Work item**:
A GitHub issue that authorizes and scopes a workflow run. Except for repository bootstrap, every change and workflow run belongs to exactly one work item.
_Avoid_: Task, ticket

**Definition issue**:
A work item that authorizes discovery and scoping work. A Work Definition run uses it as its source and creates implementation story issues rather than converting it in place.
_Avoid_: User story, implementation issue

**Story issue**:
An implementation-ready work item created by Work Definition. It states the user story, acceptance criteria, and selected implementation workflow, and authorizes one Work Implementation run.
_Avoid_: Definition issue, ticket

**Plan approval**:
The required user decision that accepts a Work Definition plan before its Story Writer creates story issues. It approves scope and story boundaries, not implementation.
_Avoid_: Automatic transition, story issue

**Feedback disposition**:
The classification of a pull-request review comment as `action`, `decline`, or `needs-user`. Code-changing actions return the workflow run to its quality gates.
_Avoid_: Accept all, ignore

**Checkpoint**:
A durable, append-only GitHub issue comment that records a completed stage, its artifacts, decision, and next allowed transitions. A checkpoint permits a workflow run to resume in another agent session or harness.
_Avoid_: Memory, handoff

**Run ledger**:
The GitHub-native source of truth for a workflow run: its structured current-state comment plus its append-only checkpoints on the work item. Labels project the current status but are not the run ledger.
_Avoid_: Local state, database record

**Status label**:
A GitHub label maintained by Agent Flow to visibly project a workflow run's status. A status label is not authoritative and can be reconstructed from the run ledger.
_Avoid_: Workflow state

**Transition**:
A declared move from one stage to another. A transition may advance the workflow or return it to an earlier stage for rework.
_Avoid_: Handoff

**Approval policy**:
The workflow-defined rule that determines whether a completed stage waits for user approval before its next transition. Approval policy belongs to a stage, not a harness.
_Avoid_: Manual mode, automatic mode

**Stage outcome**:
One of four decisions recorded at a stage checkpoint: `complete`, `rework`, `blocked`, or `failed`. The outcome determines the valid next transition and never depends on free-form prose alone.
_Avoid_: Result, status

**Checkpoint result**:
The structured file a worker submits to `agent-flow checkpoint`. It contains the stage outcome, summary, evidence, findings, and requested transition; the CLI validates it before writing the run ledger.
_Avoid_: Free-form comment, agent response

**User response**:
A durable approval, answer, redirect, or cancellation recorded in the run ledger through `agent-flow respond`. It resolves a pending approval policy or blocked stage.
_Avoid_: Chat-only answer, undocumented decision

## Example Dialogue

> User: Run Work Implementation for issue #42.
>
> Harness: The Implementer completed its stage and recorded a checkpoint. The Reviewer returned the run to Implement with three findings.
>
> User: I have reviewed the checkpoint. Resume the run with the Implementer.
