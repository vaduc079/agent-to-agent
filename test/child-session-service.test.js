import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";

import { StateStore } from "../src/storage/state-store.js";
import { ChildSessionService } from "../src/services/child-session-service.js";

function createParentContext(sessionId = "thread-123") {
  return {
    backend: "codex",
    sessionId,
    cwd: "/tmp/example-project",
    source: "codex-env",
  };
}

async function createService(overrides = {}) {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parentContext = createParentContext();
  const parentResolver = {
    resolve: async () => parentContext,
  };

  const adapter = overrides.adapter ?? {
    startSession: async ({ prompt }) => ({
      backendSessionId: "child-thread-1",
      response: `started:${prompt}`,
    }),
    resumeSession: async ({ prompt }) => ({
      response: `resumed:${prompt}`,
    }),
  };

  const processInspector = overrides.processInspector ?? {
    isRunning: () => false,
  };

  const service = new ChildSessionService({
    store,
    parentResolver,
    adapterFactory: () => adapter,
    processInspector,
    pid: overrides.pid ?? 4242,
    now: overrides.now ?? (() => "2026-04-12T15:30:00.000Z"),
  });

  return { service, store, parentContext };
}

test("registers a child with idle status", async () => {
  const { service, store, parentContext } = await createService();

  const child = await service.registerChild({
    name: "reviewer",
    label: "design reviewer",
  });

  assert.equal(child.status, "idle");
  const stored = await store.getChild(parentContext, "reviewer");
  assert.equal(stored.label, "design reviewer");
});

test("listChildren returns recovered child state for the current parent", async () => {
  const { service, store, parentContext } = await createService({
    processInspector: {
      isRunning: () => false,
    },
  });

  await store.createChild(parentContext, {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
    status: "running",
    runningPid: 9999,
    runningStartedAt: "2026-04-12T15:00:00.000Z",
  });

  const result = await service.listChildren();

  assert.equal(result.children.length, 1);
  assert.equal(result.children[0].status, "idle");
});

test("first send starts a new backend session and stores its session id", async () => {
  const { service, store, parentContext } = await createService();

  await service.registerChild({ name: "reviewer", label: "design reviewer" });
  const result = await service.sendToChild({
    name: "reviewer",
    prompt: "review this design",
  });

  assert.equal(result.response, "started:review this design");
  assert.equal(result.child.backendSessionId, "child-thread-1");

  const stored = await store.getChild(parentContext, "reviewer");
  assert.equal(stored.status, "idle");
  assert.equal(stored.lastError, null);
  assert.equal(stored.backendSessionId, "child-thread-1");
});

test("second send resumes the existing backend session", async () => {
  let resumedWith = null;
  const { service } = await createService({
    adapter: {
      startSession: async () => ({
        backendSessionId: "child-thread-1",
        response: "started",
      }),
      resumeSession: async ({ backendSessionId, prompt }) => {
        resumedWith = { backendSessionId, prompt };
        return { response: "resumed" };
      },
    },
  });

  await service.registerChild({ name: "reviewer", label: "design reviewer" });
  await service.sendToChild({ name: "reviewer", prompt: "first" });
  const result = await service.sendToChild({ name: "reviewer", prompt: "second" });

  assert.equal(result.response, "resumed");
  assert.deepEqual(resumedWith, {
    backendSessionId: "child-thread-1",
    prompt: "second",
  });
});

test("restores idle status and persists lastError when send fails", async () => {
  const { service, store, parentContext } = await createService({
    adapter: {
      startSession: async () => {
        const error = new Error("resume failed");
        error.code = "CODEX_EXEC_FAILED";
        throw error;
      },
      resumeSession: async () => {
        throw new Error("not used");
      },
    },
  });

  await service.registerChild({ name: "reviewer", label: "design reviewer" });

  await assert.rejects(
    service.sendToChild({ name: "reviewer", prompt: "review this design" }),
    /resume failed/
  );

  const stored = await store.getChild(parentContext, "reviewer");
  assert.equal(stored.status, "idle");
  assert.equal(stored.lastError.message, "resume failed");
  assert.equal(stored.runningPid, null);
});

test("rejects send when the child is actively running in another live process", async () => {
  const { service, store, parentContext } = await createService({
    processInspector: {
      isRunning: (pid) => pid === 9999,
    },
  });

  await store.createChild(parentContext, {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
    status: "running",
    runningPid: 9999,
    runningStartedAt: "2026-04-12T15:00:00.000Z",
  });

  await assert.rejects(
    service.sendToChild({ name: "reviewer", prompt: "review this design" }),
    /already running/
  );
});

test("auto-recovers stale running state before sending", async () => {
  const { service, store, parentContext } = await createService({
    adapter: {
      startSession: async ({ prompt }) => ({
        backendSessionId: "child-thread-9",
        response: `started:${prompt}`,
      }),
      resumeSession: async () => {
        throw new Error("not used");
      },
    },
    processInspector: {
      isRunning: () => false,
    },
  });

  await store.createChild(parentContext, {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
    status: "running",
    runningPid: 9999,
    runningStartedAt: "2026-04-12T15:00:00.000Z",
  });

  const result = await service.sendToChild({
    name: "reviewer",
    prompt: "review this design",
  });

  assert.equal(result.response, "started:review this design");
  const stored = await store.getChild(parentContext, "reviewer");
  assert.equal(stored.status, "idle");
  assert.equal(stored.lastError, null);
});

test("rejects invalid child names", async () => {
  const { service } = await createService();

  await assert.rejects(
    service.registerChild({ name: "../reviewer", label: "bad" }),
    /Invalid child name/
  );
});

test("rejects send when a live lock already exists", async () => {
  const { service, store, parentContext } = await createService({
    processInspector: {
      isRunning: (pid) => pid === 9999,
    },
  });

  await service.registerChild({ name: "reviewer", label: "design reviewer" });
  await store.acquireChildLock(parentContext, "reviewer", {
    pid: 9999,
    startedAt: "2026-04-12T15:00:00.000Z",
  });

  await assert.rejects(
    service.sendToChild({ name: "reviewer", prompt: "review this design" }),
    /already running/
  );
});

test("recovers a stale lock before sending", async () => {
  const { service, store, parentContext } = await createService({
    processInspector: {
      isRunning: () => false,
    },
  });

  await service.registerChild({ name: "reviewer", label: "design reviewer" });
  await store.acquireChildLock(parentContext, "reviewer", {
    pid: 9999,
    startedAt: "2026-04-12T15:00:00.000Z",
  });

  const result = await service.sendToChild({
    name: "reviewer",
    prompt: "review this design",
  });

  assert.equal(result.response, "started:review this design");
});
