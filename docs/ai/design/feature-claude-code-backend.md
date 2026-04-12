---
phase: design
title: Claude Code CLI Backend - System Design
description: Technical architecture for adding Claude Code CLI as a backend adapter
---

# System Design: Claude Code CLI Backend

## Architecture Overview

The existing adapter pattern makes this straightforward. We add a `ClaudeCodeAdapter` parallel to `CodexAdapter`, and a factory function to select the correct adapter based on the child's `backend` field.

```mermaid
graph TD
    CLI[cli.js] --> Service[ChildSessionService]
    Service --> AdapterFactory{createAdapter}
    AdapterFactory -->|backend=codex| CodexAdapter
    AdapterFactory -->|backend=claude| ClaudeCodeAdapter
    CodexAdapter -->|codex exec| CodexCLI[Codex CLI]
    ClaudeCodeAdapter -->|claude -p| ClaudeCLI[Claude Code CLI]
    Service --> StateStore
    Service --> ParentContextResolver
```

## Data Models

No changes to the child record schema. The existing `backend` field already stores the backend name as a string. Children with `backend: "claude"` will have their `backendSessionId` populated with the Claude Code session ID.

## API Design

### ClaudeCodeAdapter Interface

Matches the existing `CodexAdapter` interface:

```js
class ClaudeCodeAdapter {
  async startSession({ cwd, prompt }) → { backendSessionId, response }
  async resumeSession({ cwd, backendSessionId, prompt }) → { backendSessionId, response }
}
```

### Claude Code CLI Commands

**Start new session:**
```bash
echo "<prompt>" | claude -p --output-format json
```

**Resume existing session:**
```bash
echo "<prompt>" | claude -p --output-format json --resume <session-id>
```

## Component Breakdown

### New Files
- `src/adapters/claude-code.js` — `ClaudeCodeAdapter` class with `startSession` and `resumeSession`

### Modified Files
- `src/adapters/index.js` — New file, adapter factory: `createAdapter(backend)` returns the right adapter
- `src/cli.js` — Remove hardcoded `CodexAdapter`, use factory; accept `claude` in backend validation
- `src/services/parent-context-resolver.js` — Detect `CLAUDECODE=1` env var, resolve session ID from `~/.claude/sessions/<ppid>.json`

## Design Decisions

1. **Adapter factory injected into service**: The CLI currently hardcodes `new CodexAdapter()` in `createService()`. We'll introduce a factory function `createAdapter(backend)` in `src/adapters/index.js`. The `ChildSessionService` constructor changes from `{ adapter }` to `{ adapterFactory }` — a function `(backend) => adapter`. In `sendToChild`, the service calls `this.adapterFactory(child.backend)` to get the right adapter per child. This is minimal change, testable (inject a mock factory in tests), and the factory is reusable.

2. **Per-child adapter selection**: Since a parent session can have children with different backends, the adapter must be selected per `sendToChild` call based on the child's `backend` field, not once at service creation.

3. **JSON output parsing**: Use `--output-format json` to get structured output. The output contains a JSON object with `type: "result"`, `session_id` (string), and `result` (response text). Parse for the `type: "result"` entry to extract both fields.

4. **Stdin for prompt**: Pipe the prompt via stdin (same pattern as Codex adapter) using `claude -p`. While `claude -p` also accepts a positional prompt argument, stdin avoids shell arg length limits for large prompts.

5. **Parent context detection for Claude Code**: Claude Code sets `CLAUDECODE=1` in child process environments. While it doesn't expose a session ID env var, it stores session files at `~/.claude/sessions/<pid>.json` containing `{ pid, sessionId, cwd, startedAt, kind, entrypoint }`. The `ParentContextResolver` should:
   - Detect `CLAUDECODE=1` env var
   - Start with `process.ppid`, check for `~/.claude/sessions/<pid>.json`
   - If not found, walk up the process tree using `ps -o ppid= -p <pid>` until a matching session file is found or PID reaches 1/0. Tree walking logic lives in `src/lib/process-inspector.js` (centralized process utilities).
   - If session file found: return `backend: "claude"`, `source: "claude-session-file"`, `sessionId` from file
   - If no session file found in the tree: fall back to cwd-based generated UUID with `backend: "claude"`
   - Detection priority: `CODEX_THREAD_ID` > `CLAUDECODE=1` + session file lookup > local fallback

6. **Fallback parent store multi-backend**: The `FallbackParentStore` currently hardcodes `backend: "codex"`. It needs to accept a backend parameter so Claude Code fallback parents get `backend: "claude"`.

7. **Default backend stays `codex`**: The `--backend` flag defaults to `"codex"` regardless of parent context. Users must explicitly pass `--backend claude`.

8. **Parent/child backend independence**: Parent backend (from env detection) is decoupled from child backend. A Claude Code parent can register Codex children and vice versa.

9. **Always use session_id from response**: When resuming a session, always use the `session_id` returned in the JSON response (not a cached value) in case it changes across turns.

## Non-Functional Requirements

- **Performance**: Claude Code CLI execution time depends on the model; no additional overhead from the adapter layer.
- **Error handling**: Same pattern as Codex — capture stderr, exit code, throw descriptive errors.
- **Security**: No credentials stored by the adapter; relies on user's existing `claude` CLI authentication.
