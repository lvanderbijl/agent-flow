# Validate checkpoints through the CLI

Workers submit structured checkpoint results through `agent-flow checkpoint`, and the CLI validates the selected stage's outcome and requested transition before updating the GitHub-native run ledger. The CLI publishes a readable Markdown record alongside machine-readable state so every harness follows the same protocol without direct state mutation.
