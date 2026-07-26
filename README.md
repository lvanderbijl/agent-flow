# Agent Flow

Portable, resilient LLM coding workflows for OpenCode, Gemini CLI, Claude Code, and other harnesses.

Agent Flow uses a **Flow Manager** to assign bounded worker sessions. A GitHub issue is the durable, user-reviewable run ledger, so a workflow can recover after a harness outage, a paused session, or a manager replacement without carrying an unbounded conversation forward.

## Included Workflows

`work-definition@1.0.0`

1. Requirements Analysis uses a document-grounded grilling interview to resolve material decisions.
2. Work Plan proposes the smallest independently shippable story set and waits for user approval.
3. Story Writing creates linked, implementation-ready GitHub story issues.

`work-implementation@1.0.0`

1. Implementation changes only the scoped story in a leased Git worktree.
2. Review returns substantive findings to Implementation.
3. Smoke Test returns failures or missing evidence to Implementation.
4. Pull Request opens automatically after passing quality gates.
5. Copilot Feedback classifies comments as `action`, `decline`, or `needs-user`; code changes repeat Review and Smoke Test. It finishes at `waiting-for-merge` and can resume for later comments.

Every stage reports one of `complete`, `rework`, `blocked`, or `failed`. Workflows declare which stages require user approval.

## Quick Start

Prerequisites: Node.js 22+, Git, GitHub CLI authenticated to the target repository, and a supported harness.

```sh
git clone https://github.com/lvanderbijl/agent-flow.git
cd agent-flow
npm install
npm run build
node dist/src/cli.js workflows
```

Until the package is published, use `node /path/to/agent-flow/dist/src/cli.js` from the target repository:

```sh
node /path/to/agent-flow/dist/src/cli.js start --issue 42 --workflow work-implementation
node /path/to/agent-flow/dist/src/cli.js dispatch --issue 42 --harness opencode
node /path/to/agent-flow/dist/src/cli.js checkpoint --issue 42 --file result.yaml
```

After an npm release, the same commands can use `npx agent-flow` or a global `agent-flow` installation. Use `agent-flow respond` for approvals, answers, redirects, retries, and cancellations. Use `agent-flow resume-feedback --issue 42` when new Copilot comments arrive on a run waiting for merge.

## Harness Support

The workflow contracts and agent profiles are harness-neutral. The initial CLI adapters use verified headless modes for OpenCode and Gemini CLI. Claude Code is supported at the profile and assignment level; its process adapter will be added after its local headless interface is verified.

Adapters only dispatch a worker in the run worktree. They do not infer workflow success from model output or process exit: only a validated `agent-flow checkpoint` changes run state. A process that returns without a new checkpoint is recorded as an interruption even if it exits successfully.

## GitHub Ledger

The CLI creates one structured current-state issue comment and appends immutable checkpoint and user-response comments. It projects status through `agent-flow:*` labels while preserving unrelated labels. The GitHub ledger, not a local checkout or LLM session, is the source of truth.

Each workflow run receives a clean Git worktree at `~/.cache/agent-flow/worktrees/<owner>/<repo>/<issue>`. `agent-flow checkpoint` accepts only a clean worktree, pushes the issue branch, and records its revision in the ledger before publishing a checkpoint. An interrupted worker leaves its worktree intact and awaits a user-directed retry, redirect, or cancellation.

## Contribution Rule

Every non-bootstrap change must be authorized by a GitHub issue. Agents and contributors must reference that issue in their branch, checkpoints, commits, pull request, and final report. See [AGENTS.md](./AGENTS.md).

## Development

```sh
npm install
npm run check
npm test
npm run build
```
