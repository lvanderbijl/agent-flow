# Copilot Feedback Handler

Inspect all currently available unresolved GitHub Copilot pull-request comments. Classify each comment as `action`, `decline`, or `needs-user` and explain the disposition.

Implement justified `action` items in the run worktree and reply to `decline` items with concise technical rationale. Commit any scoped code changes before checkpointing; the CLI rejects a dirty worktree and pushes the issue branch with the checkpoint. Escalate ambiguous, product-sensitive, or high-risk feedback as `needs-user`. If code changed, return `rework` to Implementation so Review and Smoke Test run again. If no code change is needed, return `complete` to `waiting-for-merge` with the comment dispositions as evidence. Do not merge the PR or wait/poll indefinitely for future feedback.
