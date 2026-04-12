import test from "node:test";
import assert from "node:assert/strict";

import { processInspector } from "../src/lib/process-inspector.js";

test("returns false for invalid pid values", () => {
  assert.equal(processInspector.isRunning(null), false);
  assert.equal(processInspector.isRunning(-1), false);
  assert.equal(processInspector.isRunning(0), false);
});

test("returns true when process.kill succeeds", () => {
  const originalKill = process.kill;
  process.kill = () => true;

  try {
    assert.equal(processInspector.isRunning(1234), true);
  } finally {
    process.kill = originalKill;
  }
});

test("returns false when process.kill throws ESRCH", () => {
  const originalKill = process.kill;
  process.kill = () => {
    const error = new Error("missing");
    error.code = "ESRCH";
    throw error;
  };

  try {
    assert.equal(processInspector.isRunning(1234), false);
  } finally {
    process.kill = originalKill;
  }
});

test("returns true when process.kill throws EPERM", () => {
  const originalKill = process.kill;
  process.kill = () => {
    const error = new Error("forbidden");
    error.code = "EPERM";
    throw error;
  };

  try {
    assert.equal(processInspector.isRunning(1234), true);
  } finally {
    process.kill = originalKill;
  }
});

test("rethrows unexpected process.kill errors", () => {
  const originalKill = process.kill;
  process.kill = () => {
    const error = new Error("bad");
    error.code = "EINVAL";
    throw error;
  };

  try {
    assert.throws(() => processInspector.isRunning(1234), /bad/);
  } finally {
    process.kill = originalKill;
  }
});
