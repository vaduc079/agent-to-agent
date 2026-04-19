---
phase: design
title: Agent Delegation CLI Design
description: System design for a local CLI that routes parent agent requests to child Codex sessions
---

# System Design & Architecture

## Architecture Overview
The CLI is a thin local orchestration layer. It resolves the current parent session, looks up child metadata in `~/.agent-to-agent/`, and delegates actual conversation continuity to the backend's native session mechanism.

```mermaid
graph TD
  Parent[Parent agent session] --> CLI[agent-to-agent CLI]
  CLI --> Resolver[Parent context resolver]
  CLI --> Store["Local registry ~/.agent-to-agent"]
  CLI --> Service[Child session service]
  Service --> Adapter[Codex adapter]
  Adapter --> Codex[Codex CLI native sessions]
  Store --> Parents[Parent session records]
  Parents --> Children[Child metadata]
  Service --> Runs[Status + run metadata]
```

### Key components
- `Parent context resolver`: determines the current parent identity from backend environment data plus working directory.
- `Local registry`: stores parent-scoped child metadata, backend session references, status, and last-error details.
- `Child session service`: owns register, send, list, status transitions, and lock handling.
- `Codex adapter`: translates local send operations into Codex create/resume calls.
- `CLI commands`: expose `register`, `send`, and `list`.

### Technology choices
- JavaScript for simplicity and fast iteration.
- `commander.js` for CLI argument parsing.
- JSON files for v1 persistence to keep the storage model easy to inspect and recover manually.
- Codex CLI as the only executable child backend in v1.
- Child execution should occur outside sandbox because sandbox restrictions can prevent Codex from reading or writing its native session files.

## Data Models
### Parent session key
Used to scope child agents to the active parent session.

```json
{
  "backend": "codex|external",
  "sessionId": "string",
  "cwd": "absolute-path"
}
```

Notes:
- For Codex parents, `sessionId` should be auto-detected from environment when available.
- If parent session auto-detection fails, the CLI creates and persists a local fallback `sessionId`.
- `cwd` is part of the scope so the same backend session id in different directories is treated as different parent contexts.

### Child record
```json
{
  "name": "reviewer",
  "label": "design reviewer",
  "backend": "codex",
  "status": "idle",
  "backendSessionId": null,
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601",
  "lastRunAt": null,
  "lastError": null,
  "runningPid": null,
  "runningStartedAt": null
}
```

Rules:
- `name` must be unique per parent session.
- `name` must also be filesystem-safe because it maps directly to local child metadata and lock file names.
- `label` is a single free-form string that can represent either a role or a topic.
- `backendSessionId` is null until the first successful `send`.
- `status` is always `running` or `idle`.

### Run metadata
V1 keeps only lightweight metadata for recovery and debugging.

```json
{
  "childName": "reviewer",
  "startedAt": "ISO-8601",
  "finishedAt": "ISO-8601",
  "pid": 12345,
  "status": "success|error",
  "error": null
}
```

V1 does not need to store full transcript copies locally because the backend is the source of truth for conversation continuity.

### Storage layout
```text
~/.agent-to-agent/
  parents/
    <parent-key-hash>/
      parent.json
      children/
        reviewer.json
        reviewer.lock.json
        implementer.json
      runs/
        2026-04-12T14-00-00.000Z-reviewer.json
```

`<parent-key-hash>` should be derived from backend, session id, and cwd so lookups are stable and filesystem-safe.

## API Design
### CLI commands
- `agent-to-agent register <name> --label <label> [--backend codex]`
  - Resolves current parent context.
  - Validates name uniqueness within the parent.
  - Creates the child metadata record with `status=idle`.

- `agent-to-agent send <name> [prompt]`
  - Resolves current parent context.
  - Loads the child record for that parent.
  - Accepts either a positional prompt or stdin input, but not both.
  - If the child is `running`, performs simple stale-state recovery by checking whether the stored runner pid still exists.
  - Rejects if the child is still genuinely `running`.
  - Marks the child `running` and stores the current process pid plus start timestamp.
  - If `backendSessionId` is missing, starts a new Codex child session.
  - Otherwise resumes the existing Codex child session.
  - Waits for final reply, stores updated metadata, marks the child `idle`, and prints the final reply.
  - On error, stores `lastError`, marks the child `idle`, and exits non-zero.

- `agent-to-agent list`
  - Resolves current parent context.
  - Lists children for that parent with `name`, `label`, `backend`, `status`, and basic timing fields.
  - Defaults to human-readable output and supports `--json`.

### Internal adapter contract
The adapter keeps backend-specific details out of the core service layer.

```js
{
  startSession({ cwd, prompt }) => { backendSessionId, response },
  resumeSession({ cwd, backendSessionId, prompt }) => { response }
}
```

The prompt is forwarded as-is. Any backend-specific wrapper text is out of scope for v1.
Adapter failures should preserve backend-specific stderr details so sandbox or local session-file permission problems are diagnosable.

## Component Breakdown
### CLI layer
- Parses arguments.
- Routes to application services.
- Formats stdout/stderr for humans and `list --json`.

### Parent context resolver
- Reads Codex environment data, specifically `CODEX_THREAD_ID`, when present.
- Uses the current absolute working directory as part of the parent key.
- Falls back to a locally generated parent session id when native detection is unavailable.

### Registry repository
- Reads and writes JSON files under `~/.agent-to-agent/`.
- Ensures base directories exist.
- Performs atomic write patterns where possible.
- Uses per-child lock files to serialize concurrent `send` operations.

### Child session service
- Enforces uniqueness rules.
- Owns status transitions and run lifecycle.
- Prevents concurrent sends to the same child.
- Performs simple stale-state recovery using stored pid and start time before rejecting a send as already running.

### Codex adapter
- Starts non-interactive child sessions on first send.
- Resumes child sessions on subsequent sends using native backend session ids.
- Returns final reply text and persisted backend session id.
- Treats inability to access native Codex session storage as a first-class execution error.

## Design Decisions
### Thin local session layer
The CLI owns routing, storage, status, and recovery metadata. Codex owns actual conversation state. This avoids rebuilding a session engine locally.

### Codex-first backend support
V1 executes children with Codex only. The data model still includes `backend` to avoid repainting the storage schema when later adding Claude Code or others.

### Lazy child session creation
`register` only creates metadata. The first `send` creates the actual backend session. This keeps registration cheap and avoids orphaned backend sessions.

### Parent session auto-detection with fallback
For Codex parents, auto-detect the parent session from environment data when available. If unavailable, generate a local fallback parent session id and persist it. This keeps v1 usable outside ideal environments without blocking the design on full multi-backend parent introspection.

### Blocking send model
`send` waits for the final reply because it is simpler to reason about in v1 and matches the current user workflow.

### Minimal child status model
Status remains `running` or `idle`. Errors are represented by persisted `lastError`, not a third status value.

### Single metadata label
Each child stores one free-form `label` instead of separate role and topic fields. This keeps v1 registration simple while still allowing the parent to describe the child for lookup and display.

### PID-based stale recovery
When a child is marked `running`, the service stores the runner pid and start time. On the next command, if that pid no longer exists, the CLI resets the child to `idle` before proceeding. This keeps recovery simple without introducing leases or heartbeat protocols.

### Outside-sandbox execution
The CLI should be run outside sandbox for real child execution because Codex may need unrestricted access to its native session files under the user's home directory. Sandboxed failures should surface clearly in logs and command errors.

## Non-Functional Requirements
### Reliability
- Child status must be restored to `idle` after both success and failure paths.
- Local writes should be atomic enough to avoid corrupting JSON on interrupted runs.
- Stale `running` state should be recoverable with a simple pid existence check on the next command.

### Security
- `~/.agent-to-agent/` should be created with user-only permissions where practical.
- Prompts and error details may contain sensitive information, so stored metadata should be minimal by default.

### Performance
- Local lookup and metadata writes should be negligible compared with backend execution time.
- `list` should complete from local state only and should not call the backend.

### Extensibility
- New backends should slot in via additional adapters without rewriting the registry or CLI command model.
