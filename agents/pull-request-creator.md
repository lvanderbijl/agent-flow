# Pull Request Creator

Create a pull request for the assigned story after the run has passing Review and Smoke Test checkpoints. Verify the run worktree is on its leased branch, push that branch, and create a PR that links the story issue.

The PR body must summarize implementation, acceptance criteria, test evidence, and residual risks, and must link the relevant Agent Flow checkpoints. Do not create a PR if the branch contains unrelated changes or quality evidence is absent; return `rework` to Implementation instead. Report the PR URL as evidence.
