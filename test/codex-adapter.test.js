import test from "node:test";
import assert from "node:assert/strict";

import { parseCodexJsonLines } from "../src/adapters/codex.js";

test("extracts the thread id and final agent message from Codex JSONL output", () => {
  const output = [
    '{"type":"thread.started","thread_id":"thread-123"}',
    '{"type":"turn.started"}',
    '{"type":"item.completed","item":{"type":"agent_message","text":"hello"}}',
    '{"type":"turn.completed"}',
  ].join("\n");

  const parsed = parseCodexJsonLines(output);

  assert.equal(parsed.threadId, "thread-123");
  assert.equal(parsed.response, "hello");
});

test("keeps the last completed agent message when multiple messages are present", () => {
  const output = [
    '{"type":"thread.started","thread_id":"thread-123"}',
    '{"type":"item.completed","item":{"type":"agent_message","text":"first"}}',
    '{"type":"item.completed","item":{"type":"agent_message","text":"second"}}',
  ].join("\n");

  const parsed = parseCodexJsonLines(output);

  assert.equal(parsed.response, "second");
});

test("throws when Codex output does not include a thread id", () => {
  assert.throws(
    () => parseCodexJsonLines('{"type":"item.completed","item":{"type":"agent_message","text":"hello"}}'),
    /thread id/
  );
});

test("extracts agent message text from content parts when text is nested", () => {
  const output = [
    '{"type":"thread.started","thread_id":"thread-123"}',
    '{"type":"item.completed","item":{"type":"agent_message","content":[{"text":"hello "},{"text":"world"}]}}',
  ].join("\n");

  const parsed = parseCodexJsonLines(output);

  assert.equal(parsed.response, "hello world");
});

test("throws when Codex output does not include a completed agent message", () => {
  assert.throws(
    () => parseCodexJsonLines('{"type":"thread.started","thread_id":"thread-123"}'),
    /completed agent message/
  );
});

test("ignores invalid json lines in the Codex event stream", () => {
  const output = [
    "not-json",
    '{"type":"thread.started","thread_id":"thread-123"}',
    '{"type":"item.completed","item":{"type":"agent_message","text":"hello"}}',
  ].join("\n");

  const parsed = parseCodexJsonLines(output);

  assert.equal(parsed.threadId, "thread-123");
  assert.equal(parsed.response, "hello");
});
