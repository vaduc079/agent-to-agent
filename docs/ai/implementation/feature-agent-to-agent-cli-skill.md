---
phase: implementation
title: Agent-to-Agent CLI Skill Implementation
description: Implementation notes for the first local skill that teaches agents to use the CLI
---

# Implementation Guide

## Development Setup
- Work in the current repository context because the user explicitly requested no worktree.
- Use the existing Node environment already present in the repository.
- Do not add unnecessary files for the first version.

## Code Structure
- New skill path: `skills/agent-to-agent-cli/SKILL.md`
- Existing CLI path used by the skill: `src/cli.js`

## Implementation Notes

### Core Features
- State when the skill should trigger: when an agent needs to delegate work through this repository's CLI.
- Provide the default command form: `node src/cli.js`.
- Show how to register a child, send a short prompt, send a long prompt via stdin, and list children.
- Explain the minimum behavioral rules that matter to usage:
  - child names are unique per parent session
  - first `send` creates the backend session
  - later `send` calls resume that child session

### Patterns & Best Practices
- Keep examples shell-ready.
- Avoid restating low-level implementation details already covered by code and tests.
- Favor concise operating guidance over architecture notes.

## Integration Points
- The skill integrates only by pointing at the existing CLI.
- No code changes to the runtime are required for this feature.

## Error Handling
- The skill should advise reusing registered children instead of repeatedly registering the same name.
- The skill should direct long prompts to stdin when shell quoting would be awkward.

## Performance Considerations
- None beyond keeping the skill short and simple.

## Security Notes
- The skill should avoid encouraging unsafe shell patterns.
- The skill should not instruct agents to store extra prompt history outside the existing CLI behavior.
