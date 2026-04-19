---
phase: requirements
title: Claude Code CLI Backend Support
description: Add Claude Code CLI as a supported backend alongside Codex
---

# Requirements: Claude Code CLI Backend Support

## Problem Statement

The agent-to-agent CLI currently only supports Codex as a backend for child agent sessions. Users who use Claude Code CLI (`claude`) cannot delegate work to child Claude Code sessions. This limits the tool's usefulness to only Codex users, while Claude Code CLI is widely used and has a different execution model (conversation-based with `-p` print mode rather than thread-based `exec`).

## Goals & Objectives

**Primary goals:**
- Add `claude` as a supported backend value alongside `codex`
- Implement a `ClaudeCodeAdapter` that can start and resume Claude Code CLI sessions
- Allow users to register children with `--backend claude`
- Maintain full backward compatibility with existing Codex functionality

**Non-goals:**
- Supporting interactive/streaming mode (only non-interactive `-p` print mode)
- Supporting Claude Code MCP server features
- Supporting Claude Code IDE extensions
- Changing the storage or state management layer

## User Stories & Use Cases

- As a Claude Code user, I want to register a child agent with `agent-to-agent register reviewer --label "code reviewer" --backend claude` so that I can delegate work to Claude Code sessions.
- As a Claude Code user, I want to send prompts to a child with `agent-to-agent send reviewer "review this code"` and receive the response, so that my parent agent can coordinate multiple Claude Code child agents.
- As a user, I want to resume an existing Claude Code session so that the child agent has context from prior interactions.
- As a Codex user, I want existing commands to work identically so that this change doesn't break my workflow.

## Success Criteria

- `agent-to-agent register <name> --backend claude` registers a child with the claude backend
- `agent-to-agent send <name> "prompt"` starts a new Claude Code session via `claude -p` and returns the response
- Subsequent `agent-to-agent send` to the same child resumes the conversation using `claude -p --resume <session-id>`
- `agent-to-agent list` correctly shows children with `claude` backend
- All existing Codex tests continue to pass
- New tests cover the Claude Code adapter at the same level as Codex tests

## Constraints & Assumptions

- Claude Code CLI (`claude`) must be installed and authenticated on the user's machine
- Claude Code CLI supports `-p` (print mode) for non-interactive use, outputting response text to stdout
- Claude Code CLI supports `--resume <session-id>` (or `-r`) to resume a prior conversation (`--continue`/`-c` is different — it resumes the most recent conversation without specifying an ID)
- Claude Code CLI supports `--output-format json` for structured output
- The session ID is available from the JSON output (`session_id` field in `type: "result"` messages)
- Claude Code sets `CLAUDECODE=1` env var in child processes but does **not** expose a session ID env var directly (unlike Codex's `CODEX_THREAD_ID`)
- Claude Code stores session files at `~/.claude/sessions/<pid>.json` containing `{ pid, sessionId, cwd, ... }` — we can resolve the parent session ID by reading the file for the parent PID
- The adapter pattern established by `CodexAdapter` should be followed for consistency

## Design Clarifications

- **Default backend**: Always `codex`, even when running inside a Claude Code session. Users must explicitly pass `--backend claude`.
- **Mixed-backend parent sessions**: Parent backend (detected from env) is independent of child backend. A Claude Code parent can have `codex` children and vice versa.
- **Process tree walking for session file**: If `process.ppid` doesn't have a matching `~/.claude/sessions/<pid>.json`, walk up the process tree using `ps -o ppid= -p <pid>` until a matching session file is found or PID 1/0 is reached. This handles cases where `agent-to-agent` is invoked from a subshell or script within Claude Code.

## Questions & Open Items

All resolved:

- ~~What is the exact JSON output format from `claude -p --output-format json`?~~ **Resolved**: JSON output contains `type: "result"` messages with `session_id` and `result` fields.
- ~~Does Claude Code set any environment variable (like `CODEX_THREAD_ID`) that the parent context resolver should detect?~~ **Resolved**: Claude Code sets `CLAUDECODE=1` but no session ID env var. Session ID can be resolved from `~/.claude/sessions/<ppid>.json` (with process tree walk fallback).
- ~~How should `ParentContextResolver` handle Claude Code parent sessions?~~ **Resolved**: Detect `CLAUDECODE=1`, walk process tree to find a PID with a matching session file, extract `sessionId`. Fall back to cwd-based UUID only if no session file found in the tree.
