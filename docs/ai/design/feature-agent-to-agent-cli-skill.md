---
phase: design
title: Agent-to-Agent CLI Skill Design
description: Design for a simple local skill that teaches agents how to use the repository's delegation CLI
---

# System Design & Architecture

## Architecture Overview
The skill is a thin instruction layer over the existing CLI. It does not add new runtime behavior. It only gives agents a concise workflow and command examples for the current repository.

```mermaid
graph TD
  Agent --> Skill["skills/agent-to-agent-cli/SKILL.md"]
  Skill --> CLI["node src/cli.js"]
  CLI --> Service["Child session service"]
  Service --> Store["~/.agent-to-agent/"]
  Service --> Backends["codex / claude backends"]
```

- The skill decides when the CLI is appropriate.
- The skill provides stable command patterns.
- The existing CLI continues to own all execution, storage, and backend behavior.

## Data Models
The skill itself adds no new data model. It references existing CLI concepts:
- Child name
- Child label
- Backend selection
- Prompt input as either positional text or stdin

## API Design
The skill points agents to the existing CLI interface:
- `node src/cli.js register <name> --label <label> [--backend <backend>]`
- `node src/cli.js send <name> [prompt]`
- `node src/cli.js list [--json]`

The repo-local `node src/cli.js` form is the default because it avoids assuming the binary is installed on `PATH`.

## Component Breakdown
- Skill file: `skills/agent-to-agent-cli/SKILL.md`
- Existing CLI entrypoint: `src/cli.js`
- Existing command semantics: register, send, list

## Design Decisions
- Keep the skill minimal: one `SKILL.md` only.
- Prefer repo-local invocation for reliability in this repository.
- Focus on the common path before adding conventions for advanced orchestration.
- Describe behavior at a workflow level instead of duplicating implementation details from the codebase.

## Non-Functional Requirements
- The skill should be fast to load and easy to scan.
- The instructions should be specific enough to reduce misuse.
- The content should be small enough to extend later without immediate refactoring into references.
