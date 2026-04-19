import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { access, mkdtemp } from "node:fs/promises";
import os from "node:os";

import { StateStore } from "../src/storage/state-store.js";

function createParentContext(sessionId = "thread-123") {
  return {
    backend: "codex",
    sessionId,
    cwd: "/tmp/example-project",
  };
}

test("creates and lists children for a parent session", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parent = createParentContext();

  await store.createChild(parent, {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
  });

  const children = await store.listChildren(parent);

  assert.equal(children.length, 1);
  assert.equal(children[0].name, "reviewer");
  assert.equal(children[0].label, "design reviewer");
  assert.equal(children[0].status, "idle");
});

test("rejects duplicate child names within the same parent session", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parent = createParentContext();

  await store.createChild(parent, {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
  });

  await assert.rejects(
    store.createChild(parent, {
      name: "reviewer",
      label: "second reviewer",
      backend: "codex",
    }),
    /already exists/
  );
});

test("rejects invalid child names before they reach the filesystem", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parent = createParentContext();

  await assert.rejects(
    store.createChild(parent, {
      name: "../reviewer",
      label: "bad name",
      backend: "codex",
    }),
    /Invalid child name/
  );
});

test("allows the same child name in a different parent session", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });

  await store.createChild(createParentContext("thread-123"), {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
  });

  await store.createChild(createParentContext("thread-456"), {
    name: "reviewer",
    label: "second session reviewer",
    backend: "codex",
  });

  const firstChildren = await store.listChildren(createParentContext("thread-123"));
  const secondChildren = await store.listChildren(createParentContext("thread-456"));

  assert.equal(firstChildren.length, 1);
  assert.equal(secondChildren.length, 1);
  assert.notEqual(firstChildren[0].updatedAt, undefined);
  assert.equal(secondChildren[0].label, "second session reviewer");
});

test("throws when loading a missing child", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });

  await assert.rejects(
    store.getChild(createParentContext(), "missing"),
    /not registered/
  );
});

test("listChildren ignores lock files", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parent = createParentContext();

  await store.createChild(parent, {
    name: "reviewer",
    label: "design reviewer",
    backend: "codex",
  });

  await store.acquireChildLock(parent, "reviewer", {
    pid: 9999,
    startedAt: "2026-04-12T15:00:00.000Z",
  });

  const children = await store.listChildren(parent);

  assert.equal(children.length, 1);
  assert.equal(children[0].name, "reviewer");
});

test("listChildren does not create parent files for a missing parent", async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const store = new StateStore({ homeDir });
  const parent = createParentContext();

  const children = await store.listChildren(parent);

  assert.deepEqual(children, []);

  const parentFilePath = store.getParentFilePath(parent);
  await assert.rejects(access(parentFilePath), /ENOENT/);
});
