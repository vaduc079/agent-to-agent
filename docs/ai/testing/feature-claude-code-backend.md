---
phase: testing
title: Claude Code CLI Backend - Testing Strategy
description: Test plan for Claude Code CLI backend support
---

# Testing Strategy: Claude Code CLI Backend

## Test Coverage Goals

- 100% unit test coverage for new adapter code
- Integration tests for adapter factory
- Service-level tests for multi-backend send flow
- CLI-level tests for backend validation

## Unit Tests

### ClaudeCodeAdapter (`test/claude-code-adapter.test.js`)
- [x] `startSession` spawns `claude` with correct args (`-p`, `--output-format`, `json`)
- [x] `startSession` pipes prompt to stdin
- [x] `startSession` parses JSON output for session ID and response
- [x] `startSession` throws on non-zero exit code
- [x] `startSession` throws on missing session ID in output
- [x] `startSession` throws on missing response in output
- [x] `resumeSession` includes `--resume <id>` in args
- [x] `resumeSession` parses response correctly
- [x] `resumeSession` throws on non-zero exit code

### Adapter Factory (`test/adapter-factory.test.js`)
- [x] Returns `CodexAdapter` for `"codex"`
- [x] Returns `ClaudeCodeAdapter` for `"claude"`
- [x] Throws for unknown backend

### JSON Output Parser
- [x] Parses valid Claude Code JSON output
- [x] Handles multi-line JSON output
- [x] Throws on invalid/empty output

## Integration Tests

### ChildSessionService with Multiple Adapters
- [x] `sendToChild` uses correct adapter based on child's backend field
- [x] Codex child still works with adapter factory
- [x] Claude child uses ClaudeCodeAdapter

### ParentContextResolver — Claude Code Detection
- [x] Detects `CLAUDECODE=1` env var and reads `~/.claude/sessions/<ppid>.json` for session ID
- [x] Returns `backend: "claude"`, `source: "claude-session-file"` with real session ID
- [x] Walks process tree when direct ppid has no session file (finds ancestor's session file)
- [x] Stops walking at PID 1/0 without error
- [x] `CODEX_THREAD_ID` takes priority over `CLAUDECODE=1`
- [x] Falls back to local fallback with `backend: "claude"` when `CLAUDECODE=1` is set but no session file found in tree
- [x] Falls back to local fallback (codex default) when neither env var is set

### FallbackParentStore — Multi-backend
- [x] Creates fallback parents under `fallback-parents/claude/` for claude backend
- [x] Creates fallback parents under `fallback-parents/codex/` for codex backend (backward compat)
- [x] Returns correct backend field in created records

## Test Data

- Mock spawn implementation (same pattern as existing `codex-adapter.test.js`)
- Sample Claude Code JSON output fixtures (`type: "result"`, `session_id`, `result` fields)
