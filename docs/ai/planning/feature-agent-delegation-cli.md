---
phase: planning
title: Agent Delegation CLI Plan
description: Task breakdown for building the Codex-first agent delegation CLI
---

# Project Planning & Task Breakdown

## Milestones
- [ ] Milestone 1: Establish CLI foundation, parent resolution, and local storage
- [ ] Milestone 2: Deliver `register`, `send`, and `list` for Codex-backed children
- [ ] Milestone 3: Harden status transitions, recovery, and test coverage

## Task Breakdown

### Phase 1: Foundation
- [ ] Task 1.1: Initialize Node.js project structure and install `commander.js`
- [ ] Task 1.2: Define filesystem layout and JSON schemas for parent, child, and run metadata
- [ ] Task 1.3: Implement parent context resolution with Codex auto-detect via environment plus local fallback
- [ ] Task 1.4: Implement storage helpers for `~/.agent-to-agent/` with safe directory creation and atomic writes
- [ ] Task 1.5: Define the adapter interface that isolates backend-specific execution logic

### Phase 2: Core Features
- [ ] Task 2.1: Implement `register` command with uniqueness validation per parent session
- [ ] Task 2.2: Implement Codex adapter for first-send session creation and follow-up session resume
- [ ] Task 2.3: Implement `send` command with blocking execution and final-reply output
- [ ] Task 2.4: Implement `list` command to display child metadata and current status
- [ ] Task 2.5: Implement status locking so concurrent sends to the same child are rejected cleanly

### Phase 3: Hardening & Polish
- [ ] Task 3.1: Persist last-error and last-run metadata for success and failure cases
- [ ] Task 3.2: Improve CLI error messages and exit codes
- [ ] Task 3.3: Add unit tests for parent resolution, storage, and command services
- [ ] Task 3.4: Add integration tests around lazy session creation and resume behavior with mocked Codex responses
- [ ] Task 3.5: Add a short README or usage examples for the supported workflow

## Dependencies
- Parent context resolution is needed before all user-facing commands.
- Storage primitives are needed before register/list/send can be implemented safely.
- The adapter contract should be finalized before implementing the Codex adapter.
- `send` depends on both storage and Codex adapter behavior.
- Testing depends on stable command and adapter interfaces.

## Timeline & Estimates
- Phase 1: 0.5 to 1 day
- Phase 2: 1 to 2 days
- Phase 3: 0.5 to 1 day

Estimated total for v1: 2 to 4 days of focused work, depending on how much real Codex integration validation is needed.

## Risks & Mitigation
- Technical risk: Codex resume/create behavior may differ between interactive and non-interactive flows.
  - Mitigation: validate the adapter early with a small real-session spike before finalizing command behavior.
- Technical risk: parent session auto-detection may not be available in every calling environment.
  - Mitigation: keep local fallback parent session id support in the core design.
- Reliability risk: interrupted writes could leave stale `running` status.
  - Mitigation: use atomic writes and store timestamps so stale records can be diagnosed.
- Product risk: output needs may evolve beyond simple human-readable text.
  - Mitigation: keep formatting separated from service logic so JSON output can be added later.

## Resources Needed
- Node.js runtime
- `commander.js`
- A locally authenticated Codex CLI for end-to-end validation
- Documentation of Codex session resume behavior and environment variables
