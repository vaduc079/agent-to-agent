import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

import { CodexAdapter } from "../src/adapters/codex.js";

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

test("startSession runs codex exec and returns the parsed session id and response", async () => {
  let invocation = null;
  const adapter = new CodexAdapter({
    spawnImpl: createSpawnStub({
      stdout: [
        '{"type":"thread.started","thread_id":"thread-123"}',
        '{"type":"item.completed","item":{"type":"agent_message","text":"hello"}}',
      ].join("\n"),
      onSpawn: (value) => {
        invocation = value;
      },
    }),
  });

  const result = await adapter.startSession({
    cwd: "/tmp/project",
    prompt: "say hello",
  });

  assert.equal(invocation.command, "codex");
  assert.deepEqual(invocation.args, ["exec", "--json", "--skip-git-repo-check", "-"]);
  assert.equal(result.backendSessionId, "thread-123");
  assert.equal(result.response, "hello");
});

test("resumeSession runs codex exec resume and returns the parsed response", async () => {
  let invocation = null;
  const adapter = new CodexAdapter({
    spawnImpl: createSpawnStub({
      stdout: [
        '{"type":"thread.started","thread_id":"thread-999"}',
        '{"type":"item.completed","item":{"type":"agent_message","text":"welcome back"}}',
      ].join("\n"),
      onSpawn: (value) => {
        invocation = value;
      },
    }),
  });

  const result = await adapter.resumeSession({
    cwd: "/tmp/project",
    backendSessionId: "thread-999",
    prompt: "continue",
  });

  assert.deepEqual(invocation.args, [
    "exec",
    "resume",
    "--json",
    "--skip-git-repo-check",
    "thread-999",
    "-",
  ]);
  assert.equal(result.backendSessionId, "thread-999");
  assert.equal(result.response, "welcome back");
});

test("startSession surfaces non-zero exit code details", async () => {
  const adapter = new CodexAdapter({
    spawnImpl: createSpawnStub({
      stderr: "permission denied",
      exitCode: 1,
    }),
  });

  await assert.rejects(
    adapter.startSession({ cwd: "/tmp/project", prompt: "hello" }),
    (error) => {
      assert.equal(error.code, "CODEX_EXEC_FAILED");
      assert.equal(error.exitCode, 1);
      assert.match(error.stderr, /permission denied/);
      return true;
    }
  );
});

test("resumeSession surfaces non-zero exit code details", async () => {
  const adapter = new CodexAdapter({
    spawnImpl: createSpawnStub({
      stderr: "resume failed",
      exitCode: 2,
    }),
  });

  await assert.rejects(
    adapter.resumeSession({
      cwd: "/tmp/project",
      backendSessionId: "thread-111",
      prompt: "continue",
    }),
    (error) => {
      assert.equal(error.code, "CODEX_EXEC_FAILED");
      assert.equal(error.exitCode, 2);
      assert.match(error.message, /thread-111/);
      return true;
    }
  );
});

test("adapter forwards child process spawn errors", async () => {
  const adapter = new CodexAdapter({
    spawnImpl: createSpawnStub({
      error: new Error("spawn failed"),
    }),
  });

  await assert.rejects(
    adapter.startSession({ cwd: "/tmp/project", prompt: "hello" }),
    /spawn failed/
  );
});
