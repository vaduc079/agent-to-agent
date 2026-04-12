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
- [ ] Detect Codex parent session from `CODEX_THREAD_ID`
- [ ] Fall back to generated local parent session id when native detection is missing
- [ ] Include cwd in the resolved parent key

### Storage and services
- [ ] Reject duplicate child names within one parent session
- [ ] Allow the same child name in different parent sessions
- [ ] Persist `running` to `idle` transitions correctly
- [ ] Persist `lastError` on failed sends
- [ ] Reject `send` when the child is already `running`

### Codex adapter contract
- [ ] Build the correct first-send invocation
- [ ] Build the correct resume invocation when `backendSessionId` exists
- [ ] Extract the final reply and backend session id from adapter results

## Integration Tests
- [ ] Register then list a new child for the active parent
- [ ] First send creates a backend session lazily
- [ ] Second send reuses the stored backend session id
- [ ] Failed backend call restores child status to `idle`

## End-to-End Tests
- [ ] Manual or automated happy path with a real Codex child session
- [ ] Manual verification that a follow-up send continues the same child session

## Test Data
- Temporary home directory for isolated storage tests
- Mocked Codex adapter responses for deterministic integration tests

## Test Reporting & Coverage
- Use the project test runner's coverage mode once the codebase is initialized
- Track any gaps where real Codex integration cannot be fully automated

## Manual Testing
- Verify human-readable output for `register`, `send`, and `list`
- Verify behavior when running from different working directories
- Verify fallback parent resolution outside a Codex-managed environment

## Performance Testing
- No dedicated load testing required for v1
- Confirm that `list` remains local and fast even with multiple children

## Bug Tracking
- Treat broken session resume and stale `running` state as high-severity issues for v1
