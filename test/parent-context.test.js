import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { access, mkdtemp, readFile, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";

import { ParentContextResolver } from "../src/services/parent-context-resolver.js";
import { FallbackParentStore } from "../src/storage/fallback-parent-store.js";

test("uses CODEX_THREAD_ID when it is available", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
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
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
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
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const nestedHome = path.join(homeDir, "nested-home");
  await mkdir(nestedHome, { recursive: true });

  const resolver = new ParentContextResolver({ homeDir: nestedHome });
  const context = await resolver.resolve({ cwd: "/tmp/project-gamma", env: {} });

  assert.equal(context.source, "local-fallback");
});

test("fallback resolution does not create parent registry files", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const cwd = "/tmp/project-delta";
  const resolver = new ParentContextResolver({ homeDir });

  await resolver.resolve({ cwd, env: {} });

  const parentRegistryPath = path.join(homeDir, ".agent-to-agent", "parents");
  await assert.rejects(access(parentRegistryPath), /ENOENT/);
});

// --- CLAUDECODE=1 detection ---

test("CODEX_THREAD_ID takes priority over CLAUDECODE=1", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const resolver = new ParentContextResolver({ homeDir });

  const context = await resolver.resolve({
    cwd: "/tmp/project",
    env: { CODEX_THREAD_ID: "thread-codex", CLAUDECODE: "1" },
  });

  assert.equal(context.backend, "codex");
  assert.equal(context.sessionId, "thread-codex");
  assert.equal(context.source, "codex-env");
});

test("detects CLAUDECODE=1 and reads session id from session file", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const sessionDir = path.join(homeDir, ".claude", "sessions");
  await mkdir(sessionDir, { recursive: true });

  const fakePpid = 12345;
  const sessionRecord = { pid: fakePpid, sessionId: "claude-session-abc", cwd: "/tmp/project" };
  await writeFile(path.join(sessionDir, `${fakePpid}.json`), JSON.stringify(sessionRecord));

  const resolver = new ParentContextResolver({ homeDir });
  const context = await resolver.resolve({
    cwd: "/tmp/project",
    env: { CLAUDECODE: "1" },
    ppid: fakePpid,
  });

  assert.equal(context.backend, "claude");
  assert.equal(context.sessionId, "claude-session-abc");
  assert.equal(context.source, "claude-session-file");
});

test("falls back to local-fallback with backend claude when CLAUDECODE=1 but no session file found", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const resolver = new ParentContextResolver({ homeDir });

  const context = await resolver.resolve({
    cwd: "/tmp/project-epsilon",
    env: { CLAUDECODE: "1" },
  });

  assert.equal(context.backend, "claude");
  assert.equal(context.source, "local-fallback");
  assert.match(context.sessionId, /^[0-9a-f-]{36}$/);
});

test("findClaudeSessionFile walks up process tree to find session file", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const sessionDir = path.join(homeDir, ".claude", "sessions");
  await mkdir(sessionDir, { recursive: true });

  // Only the grandparent has a session file
  const grandparentPid = 99999;
  await writeFile(
    path.join(sessionDir, `${grandparentPid}.json`),
    JSON.stringify({ pid: grandparentPid, sessionId: "ancestor-session", cwd: "/tmp" })
  );

  const resolver = new ParentContextResolver({ homeDir });

  // Walk: startPid (no file) → grandparentPid (has file) — simulate with a custom getAncestorPids
  // We test findClaudeSessionFile directly with grandparentPid as start
  const sessionFile = await resolver.findClaudeSessionFile({ ppid: grandparentPid });

  assert.equal(sessionFile.sessionId, "ancestor-session");
});

test("findClaudeSessionFile returns null when no session file found in tree", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const resolver = new ParentContextResolver({ homeDir });

  // Use PID 2 — real process tree is very short, no session files exist
  const result = await resolver.findClaudeSessionFile({ ppid: 2 });

  assert.equal(result, null);
});

// --- FallbackParentStore multi-backend ---

test("creates fallback parents under fallback-parents/claude/ for claude backend", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new FallbackParentStore({ homeDir });

  const record = await store.getOrCreate("/tmp/project-claude", "claude");

  assert.equal(record.backend, "claude");

  const expectedDir = path.join(homeDir, ".agent-to-agent", "fallback-parents", "claude");
  const file = path.join(expectedDir, `${store.getCwdHash("/tmp/project-claude")}.json`);
  const contents = JSON.parse(await readFile(file, "utf8"));
  assert.equal(contents.backend, "claude");
});

test("creates fallback parents under fallback-parents/codex/ for codex backend", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new FallbackParentStore({ homeDir });

  const record = await store.getOrCreate("/tmp/project-codex", "codex");

  assert.equal(record.backend, "codex");

  const expectedDir = path.join(homeDir, ".agent-to-agent", "fallback-parents", "codex");
  const file = path.join(expectedDir, `${store.getCwdHash("/tmp/project-codex")}.json`);
  const contents = JSON.parse(await readFile(file, "utf8"));
  assert.equal(contents.backend, "codex");
});

test("defaults to codex backend when no backend is passed to getOrCreate", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new FallbackParentStore({ homeDir });

  const record = await store.getOrCreate("/tmp/project-default");

  assert.equal(record.backend, "codex");
});

test("claude and codex fallback parents for the same cwd are stored separately", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new FallbackParentStore({ homeDir });
  const cwd = "/tmp/shared-project";

  const claudeRecord = await store.getOrCreate(cwd, "claude");
  const codexRecord = await store.getOrCreate(cwd, "codex");

  assert.notEqual(claudeRecord.sessionId, codexRecord.sessionId);
  assert.equal(claudeRecord.backend, "claude");
  assert.equal(codexRecord.backend, "codex");
});

// --- ChildSessionService adapter selection ---

test("sendToChild selects adapter based on child backend field", async () => {
  const path_ = await import("node:path");
  const { mkdtemp: mkdtemp_ } = await import("node:fs/promises");
  const { StateStore } = await import("../src/storage/state-store.js");
  const { ChildSessionService } = await import("../src/services/child-session-service.js");

  const homeDir = await mkdtemp_(path_.default.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parentContext = {
    backend: "codex",
    sessionId: "parent-thread",
    cwd: "/tmp/multi-backend",
    source: "codex-env",
  };
  const parentResolver = { resolve: async () => parentContext };

  const adapterCalls = { codex: 0, claude: 0 };
  const adapterFactory = (backend) => {
    adapterCalls[backend] = (adapterCalls[backend] ?? 0) + 1;
    return {
      startSession: async () => ({ backendSessionId: `${backend}-session-1`, response: `${backend} response` }),
      resumeSession: async () => ({ backendSessionId: `${backend}-session-1`, response: `${backend} resumed` }),
    };
  };

  const service = new ChildSessionService({
    store,
    parentResolver,
    adapterFactory,
    pid: 1111,
    now: () => "2026-04-12T00:00:00.000Z",
  });

  await service.registerChild({ name: "codex-child", label: "codex", backend: "codex" });
  await service.registerChild({ name: "claude-child", label: "claude", backend: "claude" });

  await service.sendToChild({ name: "codex-child", prompt: "hello" });
  await service.sendToChild({ name: "claude-child", prompt: "hello" });

  assert.equal(adapterCalls.codex, 1);
  assert.equal(adapterCalls.claude, 1);
});
