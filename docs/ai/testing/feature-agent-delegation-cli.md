---
phase: testing
title: Agent Delegation CLI Testing Strategy
description: Testing plan for the Codex-first agent delegation CLI
---

# Testing Strategy

## Test Coverage Goals
- Unit test coverage target: 100% of new logic where practical
- Integration test scope: parent resolution, storage behavior, lazy child creation, session resume, and error recovery
- End-to-end scope: one real Codex-backed happy path if local auth/environment permits

## Unit Tests
### Parent resolver
- [x] Detect Codex parent session from `CODEX_THREAD_ID`
- [x] Fall back to generated local parent session id when native detection is missing
- [x] Include cwd in the resolved parent key
Covered by [test/parent-context.test.js](/Users/duc.vu/projects/personal/agent-to-agent/test/parent-context.test.js)

### Storage and services
- [x] Reject duplicate child names within one parent session
- [x] Allow the same child name in different parent sessions
- [x] Persist `running` to `idle` transitions correctly
- [x] Persist `lastError` on failed sends
- [x] Reject `send` when the child is already `running`
- [x] Reject invalid child names before filesystem writes
- [x] Recover stale child state and stale child lock state
Covered by [test/registry.test.js](/Users/duc.vu/projects/personal/agent-to-agent/test/registry.test.js) and [test/child-session-service.test.js](/Users/duc.vu/projects/personal/agent-to-agent/test/child-session-service.test.js)

### Codex adapter contract
- [x] Build the correct first-send invocation
- [x] Build the correct resume invocation when `backendSessionId` exists
- [x] Extract the final reply and backend session id from adapter results
- [x] Surface non-zero exit details and spawn failures
Covered by [test/codex-adapter.test.js](/Users/duc.vu/projects/personal/agent-to-agent/test/codex-adapter.test.js) and [test/codex-adapter-runtime.test.js](/Users/duc.vu/projects/personal/agent-to-agent/test/codex-adapter-runtime.test.js)

## Integration Tests
- [x] Register then list a new child for the active parent
- [x] First send creates a backend session lazily
- [x] Second send reuses the stored backend session id
- [x] Failed backend call restores child status to `idle`
Covered by [test/child-session-service.test.js](/Users/duc.vu/projects/personal/agent-to-agent/test/child-session-service.test.js)

## End-to-End Tests
- [x] Manual or automated happy path with a real Codex child session
- [x] Manual verification that a follow-up send continues the same child session
Validated with real CLI smoke runs outside sandbox:
- `node src/cli.js register smoke-phase4 --label smoke-test`
- `node src/cli.js send smoke-phase4 "reply with exactly smoke-ok"`
- `node src/cli.js send smoke-phase4 "reply with exactly smoke-ok-2"`

## Test Data
- Temporary home directory for isolated storage tests
- Mocked Codex adapter responses for deterministic integration tests

## Test Reporting & Coverage
- `npm test` passes with 40 tests
- `node --test --experimental-test-coverage` reports:
- line coverage: 98.27%
- branch coverage: 92.72%
- function coverage: 96.77%
- Remaining uncovered branches are low-value defensive paths in adapter/service/store internals

## Manual Testing
- Verify human-readable output for `register`, `send`, and `list`
- Verify behavior when running from different working directories
- Verify fallback parent resolution outside a Codex-managed environment
- Verified real child execution must run outside sandbox because sandboxed Codex session storage access fails

## Performance Testing
- No dedicated load testing required for v1
- Confirm that `list` remains local and fast even with multiple children

## Bug Tracking
- Treat broken session resume and stale `running` state as high-severity issues for v1
