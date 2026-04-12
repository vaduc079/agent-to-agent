import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { access, mkdtemp, readFile, mkdir } from "node:fs/promises";
import os from "node:os";

import { ParentContextResolver } from "../src/services/parent-context-resolver.js";

test("uses CODEX_THREAD_ID when it is available", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "a2a-home-"));
  const cwd = "/tmp/project-alpha";
  const resolver = new ParentContextResolver({ homeDir });

  const context = await resolver.resolve({
    cwd,
    env: { CODEX_THREAD_ID: "thread-123" },
  });

  assert.equal(context.backend, "codex");
  assert.equal(context.sessionId, "thread-123");
  assert.equal(context.source, "codex-env");
  assert.equal(context.cwd, cwd);
});

test("creates and reuses a local fallback session id when CODEX_THREAD_ID is missing", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "a2a-home-"));
  const cwd = "/tmp/project-beta";
  const resolver = new ParentContextResolver({ homeDir });

  const firstContext = await resolver.resolve({ cwd, env: {} });
  const secondContext = await resolver.resolve({ cwd, env: {} });

  assert.equal(firstContext.backend, "codex");
  assert.equal(secondContext.sessionId, firstContext.sessionId);
  assert.equal(firstContext.source, "local-fallback");
  assert.match(firstContext.sessionId, /^[0-9a-f-]{36}$/);

  const fallbackDir = path.join(homeDir, ".agent-to-agent", "fallback-parents", "codex");
  const entries = await readFile(path.join(fallbackDir, `${firstContext.cwdHash}.json`), "utf8");
  const parsed = JSON.parse(entries);

  assert.equal(parsed.sessionId, firstContext.sessionId);
});

test("creates fallback storage directories on demand", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "a2a-home-"));
  const nestedHome = path.join(homeDir, "nested-home");
  await mkdir(nestedHome, { recursive: true });

  const resolver = new ParentContextResolver({ homeDir: nestedHome });
  const context = await resolver.resolve({ cwd: "/tmp/project-gamma", env: {} });

  assert.equal(context.source, "local-fallback");
});

test("fallback resolution does not create parent registry files", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "a2a-home-"));
  const cwd = "/tmp/project-delta";
  const resolver = new ParentContextResolver({ homeDir });

  await resolver.resolve({ cwd, env: {} });

  const parentRegistryPath = path.join(homeDir, ".agent-to-agent", "parents");
  await assert.rejects(access(parentRegistryPath), /ENOENT/);
});
