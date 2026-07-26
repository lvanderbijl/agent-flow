# Agent Flow Contributor Rules

## Scope

Every non-bootstrap change requires a GitHub issue. Use an issue branch named `issue/<number>-<slug>` and reference the issue in commits and pull requests.

## Architecture

- Keep workflow state in the GitHub-native run ledger, never in an LLM session or target repository files.
- Workflows and agent profiles are packaged with the CLI; target repositories only provide the scoped issue and leased worktree.
- Preserve the four stage outcomes: `complete`, `rework`, `blocked`, and `failed`.
- Only the CLI writes Agent Flow ledger comments and labels.
- Treat a worker exit without a validated checkpoint as an interruption. Preserve its worktree and wait for a user response.

## Verification

Run `npm run check` and `npm test` for TypeScript or workflow changes. Add tests for every workflow-transition or ledger-state change.
