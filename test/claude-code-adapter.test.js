import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

import { ClaudeCodeAdapter, parseClaudeCodeJsonOutput } from "../src/adapters/claude-code.js";

function createSpawnStub({ stdout = "", stderr = "", exitCode = 0, error = null, onSpawn } = {}) {
  return (command, args) => {
    onSpawn?.({ command, args });

    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();

    process.nextTick(() => {
      if (error != null) {
        child.emit("error", error);
        return;
      }

      if (stdout.length > 0) {
        child.stdout.write(stdout);
      }

      if (stderr.length > 0) {
        child.stderr.write(stderr);
      }

      child.stdout.end();
      child.stderr.end();
      child.emit("close", exitCode);
    });

    return child;
  };
}

const VALID_OUTPUT = JSON.stringify({
  type: "result",
  subtype: "success",
  session_id: "session-abc",
  result: "hello from claude",
  is_error: false,
});

// --- parseClaudeCodeJsonOutput ---

test("parses valid Claude Code JSON output", () => {
  const parsed = parseClaudeCodeJsonOutput(VALID_OUTPUT);

  assert.equal(parsed.sessionId, "session-abc");
  assert.equal(parsed.response, "hello from claude");
});

test("handles multi-line output by finding the result line", () => {
  const output = [
    '{"type":"system","subtype":"init"}',
    VALID_OUTPUT,
  ].join("\n");

  const parsed = parseClaudeCodeJsonOutput(output);

  assert.equal(parsed.sessionId, "session-abc");
  assert.equal(parsed.response, "hello from claude");
});

test("ignores invalid json lines and finds the result", () => {
  const output = ["not-json", "", VALID_OUTPUT].join("\n");

  const parsed = parseClaudeCodeJsonOutput(output);

  assert.equal(parsed.sessionId, "session-abc");
});

test("throws when output does not contain a result message", () => {
  assert.throws(
    () => parseClaudeCodeJsonOutput('{"type":"system","subtype":"init"}'),
    /result message/
  );
});

test("throws when output is empty", () => {
  assert.throws(() => parseClaudeCodeJsonOutput(""), /result message/);
});

test("throws when result has is_error true", () => {
  const errorOutput = JSON.stringify({
    type: "result",
    session_id: "session-abc",
    result: "something went wrong",
    is_error: true,
  });

  assert.throws(
    () => parseClaudeCodeJsonOutput(errorOutput),
    /error result/
  );
});

test("returns empty string response when result field is absent", () => {
  const output = JSON.stringify({
    type: "result",
    session_id: "session-abc",
    is_error: false,
  });

  const parsed = parseClaudeCodeJsonOutput(output);

  assert.equal(parsed.response, "");
});

// --- ClaudeCodeAdapter.startSession ---

test("startSession spawns claude with correct args", async () => {
  let invocation = null;
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({
      stdout: VALID_OUTPUT,
      onSpawn: (value) => {
        invocation = value;
      },
    }),
  });

  await adapter.startSession({ cwd: "/tmp/project", prompt: "say hello" });

  assert.equal(invocation.command, "claude");
  assert.deepEqual(invocation.args, ["-p", "--output-format", "json"]);
});

test("startSession pipes prompt via stdin", async () => {
  let writtenToStdin = "";
  const spawnImpl = (command, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();

    child.stdin.on("data", (chunk) => {
      writtenToStdin += chunk.toString();
    });

    process.nextTick(() => {
      child.stdout.write(VALID_OUTPUT);
      child.stdout.end();
      child.stderr.end();
      child.emit("close", 0);
    });

    return child;
  };

  const adapter = new ClaudeCodeAdapter({ spawnImpl });
  await adapter.startSession({ cwd: "/tmp/project", prompt: "my prompt" });

  assert.equal(writtenToStdin, "my prompt");
});

test("startSession returns session id and response from parsed output", async () => {
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({ stdout: VALID_OUTPUT }),
  });

  const result = await adapter.startSession({ cwd: "/tmp/project", prompt: "hello" });

  assert.equal(result.backendSessionId, "session-abc");
  assert.equal(result.response, "hello from claude");
});

test("startSession throws on non-zero exit code", async () => {
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({ stderr: "auth error", exitCode: 1 }),
  });

  await assert.rejects(
    adapter.startSession({ cwd: "/tmp/project", prompt: "hello" }),
    (error) => {
      assert.equal(error.code, "CLAUDE_CODE_EXEC_FAILED");
      assert.equal(error.exitCode, 1);
      assert.match(error.stderr, /auth error/);
      return true;
    }
  );
});

test("startSession throws when output has no result message", async () => {
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({ stdout: '{"type":"system"}' }),
  });

  await assert.rejects(
    adapter.startSession({ cwd: "/tmp/project", prompt: "hello" }),
    /result message/
  );
});

test("startSession forwards child process spawn errors", async () => {
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({ error: new Error("claude not found") }),
  });

  await assert.rejects(
    adapter.startSession({ cwd: "/tmp/project", prompt: "hello" }),
    /claude not found/
  );
});

// --- ClaudeCodeAdapter.resumeSession ---

test("resumeSession includes --resume <id> in args", async () => {
  let invocation = null;
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({
      stdout: VALID_OUTPUT,
      onSpawn: (value) => {
        invocation = value;
      },
    }),
  });

  await adapter.resumeSession({
    cwd: "/tmp/project",
    backendSessionId: "session-xyz",
    prompt: "continue",
  });

  assert.deepEqual(invocation.args, ["-p", "--output-format", "json", "--resume", "session-xyz"]);
});

test("resumeSession returns updated session id and response", async () => {
  const resumeOutput = JSON.stringify({
    type: "result",
    session_id: "session-xyz",
    result: "welcome back",
    is_error: false,
  });

  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({ stdout: resumeOutput }),
  });

  const result = await adapter.resumeSession({
    cwd: "/tmp/project",
    backendSessionId: "session-xyz",
    prompt: "continue",
  });

  assert.equal(result.backendSessionId, "session-xyz");
  assert.equal(result.response, "welcome back");
});

test("resumeSession throws on non-zero exit code", async () => {
  const adapter = new ClaudeCodeAdapter({
    spawnImpl: createSpawnStub({ stderr: "session not found", exitCode: 2 }),
  });

  await assert.rejects(
    adapter.resumeSession({
      cwd: "/tmp/project",
      backendSessionId: "session-xyz",
      prompt: "continue",
    }),
    (error) => {
      assert.equal(error.code, "CLAUDE_CODE_EXEC_FAILED");
      assert.equal(error.exitCode, 2);
      assert.match(error.message, /session-xyz/);
      return true;
    }
  );
});
