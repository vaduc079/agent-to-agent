---
phase: requirements
title: Agent-to-Agent CLI Skill Requirements
description: Requirements for a simple skill that tells an agent how to use the local agent-to-agent CLI
---

# Requirements & Problem Understanding

## Problem Statement
Agents working in this repository do not have a dedicated local skill that tells them when and how to use the `agent-to-agent` CLI. The current workaround is to infer usage from the codebase or README, which is slower and less consistent than a focused skill.

The affected users are agents operating inside this repository and the human user coordinating them. The desired outcome is a simple skill under `./skills/` that gives an agent a reliable delegation workflow using this project's CLI.

## Goals & Objectives
- Primary goal: create a minimal skill under `./skills/` that teaches an agent to use the local `agent-to-agent` CLI.
- Primary goal: cover the three core operations: register a child, send a prompt, and list children.
- Primary goal: prefer a repo-local invocation that works immediately in this project.
- Secondary goal: keep the skill small and easy to extend later.
- Non-goal: build a full multi-step delegation framework inside the skill.
- Non-goal: add scripts, assets, or complex agent metadata unless they are clearly needed.

## User Stories & Use Cases
- As an agent working in this repo, I want concise instructions for using the local CLI so I can delegate work without re-reading the implementation.
- As an agent, I want a safe default command form so I can run the CLI even if it is not globally linked.
- As an agent, I want to know how to send both short prompts and longer stdin-based prompts.
- As an agent, I want to understand the parent/child behavior at a high level so I do not misuse registration or session continuity.

Key workflow:
1. Agent decides delegation is useful.
2. Agent registers a child if it does not already exist.
3. Agent sends a prompt to that child.
4. Agent lists children when it needs status or lookup help.

Edge cases:
- Child already exists.
- Long prompt should go through stdin instead of shell-escaped inline text.
- Backend defaults to `codex`, but `claude` is also available.

## Success Criteria
- A skill folder exists under `./skills/` with a valid `SKILL.md`.
- The skill clearly states when it should be used.
- The skill includes working examples for `register`, `send`, and `list`.
- The skill prefers a local command form that works from this repository.
- The skill remains intentionally small and does not introduce unnecessary files.

## Constraints & Assumptions
- The skill should live under `./skills/` because that is the requested local location.
- The repository already contains the CLI implementation at `src/cli.js`.
- The user explicitly requested no worktree, so this work stays in the current repository context.
- The first version should optimize for clarity and immediate usability over completeness.

## Questions & Open Items
- No blocking open items for the simple first version.
- A later version may add stronger guidance for prompt structure, child naming conventions, or backend selection.
