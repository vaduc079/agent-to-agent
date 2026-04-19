---
name: agent-to-agent-cli
description: Use when you need to delegate work through the agent-to-agent CLI by registering a child, sending it a prompt, or listing existing children.
---

# Agent-to-Agent CLI

Use this skill when you want to hand a bounded task to a named child agent through the `agent-to-agent` CLI.

## Workflow

1. Register a child once.
2. Send prompts to that same child name for follow-up work.
3. List children when you need to inspect names, status, backend, or last run time.

The first `send` creates the backend-native child session. Later `send` calls resume that same child session.

## Commands

Register a child:

```bash
agent-to-agent register reviewer --label "design reviewer"
```

Register with a specific backend:

```bash
agent-to-agent register reviewer --label "design reviewer" --backend claude
```

Send a short prompt:

```bash
agent-to-agent send reviewer "Review the design doc for missing edge cases."
```

Send a longer prompt through stdin:

```bash
cat prompt.txt | agent-to-agent send reviewer
```

List children:

```bash
agent-to-agent list
agent-to-agent list --json
```

## Operating Rules

- Reuse the same child name when you want session continuity.
- Do not register the same child name twice for the same parent session.
- Use a short, stable child name such as `reviewer`, `implementer`, or `tester`.
- Put role or topic detail in `--label`.
- Prefer stdin for long or multiline prompts.

## Notes

- Child names are scoped to the current parent session and working directory.
- The default backend is `codex`.
- If a child was previously registered, go straight to `send`.
- If `list` shows no child with the name you need, register it first.
