import test from "node:test";
import assert from "node:assert/strict";

import { createAdapter } from "../src/adapters/index.js";
import { CodexAdapter } from "../src/adapters/codex.js";
import { ClaudeCodeAdapter } from "../src/adapters/claude-code.js";

test("returns CodexAdapter for codex backend", () => {
  const adapter = createAdapter("codex");
  assert.ok(adapter instanceof CodexAdapter);
});

test("returns ClaudeCodeAdapter for claude backend", () => {
  const adapter = createAdapter("claude");
  assert.ok(adapter instanceof ClaudeCodeAdapter);
});

test("throws for unknown backend", () => {
  assert.throws(
    () => createAdapter("openai"),
    /Unknown backend "openai"/
  );
});
