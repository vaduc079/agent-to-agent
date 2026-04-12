---
phase: requirements
title: Agent Delegation CLI Requirements
description: Requirements for a CLI that lets a parent AI agent delegate work to child agent sessions
---

# Requirements & Problem Understanding

## Problem Statement
AI agents such as Codex or Claude Code need a simple local mechanism to delegate work to another agent instance while preserving the child agent's own session continuity. Today this workflow is ad hoc: the parent has no stable registry of children, no simple way to continue talking to the same child session, and no lightweight status view to see whether a child is busy.

The feature is a local CLI that lets a parent session register child agents, send them prompts, and inspect their state. Each child belongs to exactly one parent session in one working directory, and the child should continue in the same backend-native session across multiple sends.

## Goals & Objectives
### Primary goals
- Provide a JavaScript CLI using `commander.js`.
- Let a parent register a named child agent with a single free-form label field for role or topic metadata.
- Let a parent send a raw prompt to a registered child and block until the child returns a final reply.
- Let `send` accept either a positional prompt argument or stdin input for longer prompts.
- Persist the child-to-backend-session mapping so follow-up sends continue the same child session.
- Let a parent list its registered children and each child's current status.
- Store all local state under `~/.agent-to-agent/`.

### Secondary goals
- Auto-detect the current Codex parent session when possible.
- Keep the local layer thin by reusing the backend's native session mechanism instead of reimplementing conversation state.
- Keep the metadata model extensible enough to support more backends later.
- Provide an agent-friendly `--json` output mode for `list` while keeping human-readable output as the default.

### Non-goals
- Supporting more than one parent backend or executable child backend in v1. V1 supports Codex parents and Codex child execution only.
- Rewriting, augmenting, or templating the parent prompt before sending it to the child.
- Building async job queues, streaming orchestration, or webhook-based status updates.
- Building a general multi-agent planner or memory system beyond local registry needs.
- Replacing the backend's native conversation persistence.
- Silently replacing a missing or broken child backend session with a fresh session.

## User Stories & Use Cases
- As a parent agent, I want to register a child named `reviewer` with metadata so I can refer to it consistently later.
- As a parent agent, I want to send `review this abc` to `reviewer` and receive the final reply in the same CLI call.
- As a parent agent, I want to send a follow-up such as `ok I fixed the result...` to the same child and continue that child's existing backend session instead of starting over.
- As a parent agent, I want to list all children registered under my current parent session so I can see which children exist and whether they are `running` or `idle`.
- As a parent agent, I want to pipe a long prompt into `send` without having to escape multiline shell input.
- As a parent agent, I want duplicate child names rejected within the same parent session so name lookup is unambiguous.
- As a parent agent, I want a failed child run to return the child to `idle` and preserve the error for inspection.
- As a parent agent, I want a stale `running` marker from a crashed process to recover automatically so the child is not stuck forever.

### Key workflows
1. Parent invokes `register` in a working directory.
2. CLI resolves the current parent session identity.
3. CLI stores child metadata locally without creating a backend session yet.
4. Parent invokes `send` with a raw prompt.
5. CLI marks the child `running`, creates the backend session on first send or resumes it on later sends, waits for the final reply, stores the backend session id, and returns the child to `idle`.
6. Parent invokes `list` to inspect registered children and statuses.

### Prompt input modes
- `send` accepts a positional prompt argument for short prompts.
- `send` also accepts stdin when no positional prompt argument is provided.
- V1 should reject calls that provide both a prompt argument and stdin at the same time.

### Edge cases
- Parent session auto-detection is unavailable.
- `send` is called for a child whose backend session has not been created yet.
- `send` is called while the child is already `running`.
- A backend call fails after the child was marked `running`.
- A previous process crashes and leaves the child incorrectly marked `running`.
- Codex cannot resume a stored child backend session id.
- A parent uses the same child name in a different parent session or different working directory.

## Success Criteria
- A parent can register a child with a unique name per parent session.
- First `send` lazily creates a Codex child session and stores its native backend session id.
- Subsequent `send` calls continue the same Codex child session.
- `list` only shows children belonging to the current resolved parent session.
- `list` defaults to human-readable output and supports `--json` for agent consumption.
- Child status is always one of `running` or `idle`.
- On backend failure, child status returns to `idle` and the last error is persisted.
- On resume failure, `send` fails loudly and does not silently create a replacement child session.
- On stale-state detection from a previous crashed process, the CLI recovers the child back to `idle` using simple local recovery logic.
- Local state is persisted under `~/.agent-to-agent/` with enough data to recover child mappings across CLI invocations.
- For Codex parents, the CLI can auto-detect the parent session from environment data when available.
- If Codex parent auto-detection is unavailable, the CLI can fall back to a locally generated parent session id for that Codex parent context.

## Constraints & Assumptions
### Technical constraints
- Implementation language is JavaScript.
- CLI framework is `commander.js`.
- V1 supports Codex parents only.
- V1 child execution backend is Codex only.
- Local storage must live in `~/.agent-to-agent/`.
- Real child execution should run outside sandbox because sandboxed Codex execution can block backend session persistence.
- The parent prompt must be forwarded to the child as-is.
- The local tool should remain a thin registry/orchestration layer over backend-native sessions.

### Assumptions
- Codex exposes enough local context to make parent session auto-detection feasible in v1.
- Codex returns or preserves a native session id that can be used for follow-up sends.
- Blocking until final reply is acceptable for v1.
- Simple stale-state recovery can rely on local process metadata such as pid and timestamps instead of a more complex lease system.
- Local persistence can remain metadata-only in v1 and does not need to duplicate full prompts or full child replies.
- A future version may support other backends, so child metadata should include a backend field even if only `codex` is valid in v1.

## Questions & Open Items
- No blocking open items for v1 requirements review.
- A later version may decide whether to add a dedicated `inspect` command for richer child details.
