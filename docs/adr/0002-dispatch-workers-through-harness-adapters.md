# Dispatch workers through harness adapters

The Flow Manager delegates through a harness-agnostic CLI contract that creates bounded assignment packets and validates standardized checkpoints. Harness adapters may use native subagents or process-based invocation, but they cannot change workflow semantics; this enables managed delegation across OpenCode, Gemini CLI, Claude Code, and future harnesses.
