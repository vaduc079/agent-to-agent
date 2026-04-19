---
phase: testing
title: Agent-to-Agent CLI Skill Testing
description: Validation plan for the first local skill that teaches agents to use the CLI
---

# Testing Strategy

## Test Coverage Goals
- Validate that the new feature docs satisfy `ai-devkit` feature lint.
- Validate that the existing project test suite still passes after adding the skill files.
- Manually inspect the skill for command correctness against the current CLI.

## Unit Tests
No new code-path unit tests are required for this first version because the change adds documentation and a skill file only.

## Integration Tests
- [ ] `npx ai-devkit@latest lint --feature agent-to-agent-cli-skill`
- [ ] `node --test`

## End-to-End Tests
- [ ] Manual review that command examples match the current CLI interface

## Test Data
- Existing repository code and docs

## Test Reporting & Coverage
- Record whether feature lint passes.
- Record whether the existing Node test suite passes.
- Note that there is no new runtime code coverage to report.

## Manual Testing
- Verify the skill reads clearly and gives enough information for a first delegation flow.
- Verify the examples use the repo-local CLI path.

## Performance Testing
Not applicable for this feature.

## Bug Tracking
- Any issues found should be handled as follow-up skill refinements, not runtime CLI bugs unless the examples expose a real mismatch.
