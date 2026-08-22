# Use a GitHub-native workflow ledger

Agent Flow stores canonical workflow-run state in one structured current-state comment and stage decisions and outputs in append-only checkpoint comments on the work item. Labels mirror status for visibility but are not canonical; the CLI reconstructs state from the issue after an interrupted harness session without coupling coordination data to a target repository or operating a separate service.
