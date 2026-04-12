---
phase: planning
title: Claude Code CLI Backend - Planning
description: Task breakdown for implementing Claude Code CLI backend support
---

# Planning: Claude Code CLI Backend

## Milestones

- [x] Milestone 1: Claude Code adapter with start/resume
- [x] Milestone 2: Multi-backend support in CLI and service layer
- [x] Milestone 3: Parent context detection for Claude Code sessions

## Task Breakdown

### Phase 1: Foundation — Claude Code Adapter

- [x] Task 1.1: Create `src/adapters/claude-code.js` with `ClaudeCodeAdapter` class
  - Implement `startSession({ cwd, prompt })` — runs `claude -p --output-format json`, parses JSON output for session ID and response text
  - Implement `resumeSession({ cwd, backendSessionId, prompt })` — runs `claude -p --output-format json --resume <id>`, parses response
  - Implement `parseClaudeCodeJsonOutput(output)` to extract `session_id` and `result` from JSON `type: "result"` message
  - Follow same spawn/error pattern as `CodexAdapter`

- [x] Task 1.2: Create `src/adapters/index.js` — adapter factory
  - `createAdapter(backend)` returns `CodexAdapter` or `ClaudeCodeAdapter`
  - Throws on unknown backend

### Phase 2: Integration — Multi-backend CLI & Service

- [x] Task 2.1: Update `src/services/child-session-service.js` to support multiple adapters
  - Change constructor from `{ adapter }` to `{ adapterFactory }` — a function `(backend) => adapter`
  - In `sendToChild`, call `this.adapterFactory(child.backend)` to get the right adapter

- [x] Task 2.2: Update `src/cli.js`
  - Remove `assertCodexBackend` — replace with validation that accepts `codex` and `claude`
  - Update `createService()` to use adapter factory
  - Update CLI description to mention both backends

### Phase 3: Parent Context Detection

- [x] Task 3.1: Update `src/services/parent-context-resolver.js`
  - Detect `CLAUDECODE=1` env var to identify Claude Code parent sessions
  - Walk process tree starting from `process.ppid`: check `~/.claude/sessions/<pid>.json`, if not found use `ps -o ppid= -p <pid>` to get next ancestor, repeat until found or PID 1/0
  - Add `getAncestorPids(startPid)` to `src/lib/process-inspector.js` for tree walking logic
  - Return `backend: "claude"`, `source: "claude-session-file"` when session file found
  - If `CLAUDECODE=1` is set but no session file found in tree, fall back to cwd-based UUID with `backend: "claude"`, `source: "local-fallback"`
  - Priority: `CODEX_THREAD_ID` > `CLAUDECODE=1` + session file tree walk > local fallback (defaults to codex)

- [x] Task 3.2: Update `src/storage/fallback-parent-store.js`
  - Accept `backend` parameter instead of hardcoding `"codex"`
  - Store fallback parents under backend-specific subdirectory (e.g., `fallback-parents/claude/`)
  - Maintain backward compatibility: existing `fallback-parents/codex/` data unaffected

## Dependencies

- Task 1.1 is independent, can start immediately
- Task 1.2 depends on 1.1
- Task 2.1 depends on 1.2
- Task 2.2 depends on 2.1
- Task 3.1 depends on 2.2 (but could be parallel if interface is agreed)
- Task 3.2 depends on 3.1

## Risks & Mitigation

| Risk | Mitigation |
|------|-----------|
| Claude Code CLI JSON output format may differ from expectations | Verify with actual `claude -p --output-format json` output before implementing parser |
| Claude Code may not expose session ID in output | Check docs/test CLI; fall back to generating our own ID if needed |
| Breaking existing Codex functionality | All existing tests must pass; adapter factory must default to codex |
