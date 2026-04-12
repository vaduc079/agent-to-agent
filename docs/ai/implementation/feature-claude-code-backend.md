---
phase: implementation
title: Claude Code CLI Backend - Implementation Guide
description: Technical implementation notes for Claude Code CLI backend support
---

# Implementation Guide: Claude Code CLI Backend

## Development Setup

- Working in worktree: `.worktrees/feature-claude-code-backend`
- Branch: `feature-claude-code-backend`
- Dependencies: `commander` (already installed), Node.js built-ins only

## Code Structure

```
src/
  adapters/
    codex.js          # Existing — unchanged
    claude-code.js    # New — ClaudeCodeAdapter
    index.js          # New — adapter factory
  services/
    child-session-service.js  # Modified — multi-adapter support
    parent-context-resolver.js # Modified — Claude env detection
  storage/
    state-store.js            # Unchanged
    fallback-parent-store.js  # Modified — accept backend param, store under backend-specific subdirectory
  cli.js                      # Modified — accept claude backend
```

## Implementation Notes

### Claude Code CLI Invocation

**New session:**
```bash
echo "prompt" | claude -p --output-format json
```

**Resume session:**
```bash
echo "prompt" | claude -p --output-format json --resume <session-id>
```

### JSON Output Parsing

The `claude -p --output-format json` output returns a JSON object with:
```json
{
  "type": "result",
  "subtype": "success",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "result": "The response text",
  "is_error": false,
  ...
}
```

Extract:
- `session_id` — for resume capability (used with `--resume`)
- `result` — response text content
- Check `is_error` / `subtype` for error detection

### Error Handling

Follow the same pattern as `CodexAdapter`:
- Capture stdout and stderr
- Check exit code
- Create descriptive error with code `CLAUDE_CODE_EXEC_FAILED`
