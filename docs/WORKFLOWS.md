# Workflow Contracts

## Shared Contract

A workflow is a versioned directed graph. A stage binds an agent profile, an approval policy, a normal completion transition, and zero or more rework transitions.

Workers consume a generated assignment packet and submit a JSON or YAML result with:

```yaml
outcome: complete # complete | rework | blocked | failed
summary: Concise, reviewable account of the stage result.
evidence:
  - name: Tests
    value: npm test passed
findings: []
requestedTransition: review
question: Optional; required for blocked checkpoints.
```

The CLI rejects a result if its outcome or requested transition is not valid for the current stage. It also rejects a dirty run worktree; it pushes the issue branch and records its revision before publishing the checkpoint. `blocked` requires a question. `failed` preserves diagnostics and awaits a user response. A worker process that exits before a checkpoint is an interruption, not a failed checkpoint; its worktree is retained until the user chooses recovery.

## Work Definition

```text
requirements-analysis --> work-plan --(user approval)--> story-writing --> completed
                         |                                  |
                         +---------- rework -----------------+
```

`requirements-analysis`

- Profile: `requirements-analyst`
- Completion: `work-plan`
- The analyst examines repository documentation and code, then grills material ambiguities one at a time. It cannot invent product decisions.

`work-plan`

- Profile: `work-planner`
- Completion: `story-writing`, after user approval
- Rework: `requirements-analysis`
- Produces independently shippable story proposals, including acceptance criteria and test strategy.

`story-writing`

- Profile: `story-writer`
- Completion: `completed`
- Rework: `requirements-analysis`, `work-plan`
- Creates linked implementation-ready story issues. Each selects `work-implementation`.

## Work Implementation

```text
implementation --> review --> smoke-test --> pull-request --> copilot-feedback --> waiting-for-merge
      ^              |            |               |                  |
      +--------------+------------+---------------+------------------+
                    rework to implementation
```

`implementation`

- Profile: `implementer`
- Completion: `review`

`review`

- Profile: `reviewer`
- Completion: `smoke-test`
- Rework: `implementation`

`smoke-test`

- Profile: `smoke-tester`
- Completion: `pull-request`
- Rework: `implementation`

`pull-request`

- Profile: `pull-request-creator`
- Completion: `copilot-feedback`
- Rework: `implementation`
- Creates a PR automatically only after passing review and smoke-test evidence exists.

`copilot-feedback`

- Profile: `copilot-feedback-handler`
- Completion: `waiting-for-merge`
- Rework: `implementation`
- Classifies comments as `action`, `decline`, or `needs-user`. A code-changing action loops through Review and Smoke Test. The workflow does not auto-merge or poll indefinitely; call `agent-flow resume-feedback` for new comments.
