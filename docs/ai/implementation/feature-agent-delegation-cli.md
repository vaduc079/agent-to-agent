---
phase: implementation
title: Agent Delegation CLI Implementation Guide
description: Initial implementation notes for the Codex-first agent delegation CLI
---

# Implementation Guide

## Development Setup
- Use JavaScript with Node.js.
- Install `commander.js` for the CLI surface.
- Keep runtime dependencies minimal in v1.

## Code Structure
- `src/cli.js`: command registration and top-level error handling
- `src/commands/`: `register`, `send`, `list`
- `src/services/`: parent resolution and child session workflows
- `src/adapters/`: Codex backend adapter
- `src/storage/`: filesystem repositories and JSON helpers
- `src/lib/`: shared utilities such as hashing, timestamps, and formatting

## Implementation Notes
### Core features
- `register`: create child metadata only; do not create backend sessions here
- `send`: resolve parent, acquire child record, mark running, create/resume backend session, persist results, mark idle
- `list`: read local state only; do not hit Codex

### Patterns & best practices
- Keep backend-specific shell invocation inside the adapter layer
- Keep parent resolution independent from command parsing
- Prefer small pure functions for path derivation and record updates
- Validate child names before turning them into filesystem paths
- Use per-child lock files to prevent concurrent sends from racing on the same child record

## Integration Points
- Codex CLI for child execution and session resume
- Local filesystem under `~/.agent-to-agent/`

## Error Handling
- Always attempt to restore child status to `idle`
- Persist `lastError` when backend operations fail
- Return non-zero exit codes for command failures

## Performance Considerations
- Avoid backend calls in `list`
- Keep writes small and localized to the affected child/run files

## Security Notes
- Minimize sensitive data stored in local JSON
- Prefer user-only permissions on the local state directory
