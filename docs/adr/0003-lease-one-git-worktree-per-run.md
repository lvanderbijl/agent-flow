# Lease one Git worktree per run

Agent Flow creates and verifies one clean Git worktree on the work item's branch for each workflow run. Sequential workers share this run worktree, isolating their changes from a user's checkout and giving the Flow Manager a reproducible workspace; parallel execution is deferred until it can lease separate worktrees safely.
