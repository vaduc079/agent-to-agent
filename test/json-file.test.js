import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";

import {
  ensureDirectory,
  fileExists,
  readJsonFile,
  removeFileIfPresent,
  writeJsonFile,
} from "../src/lib/json-file.js";

test("ensureDirectory creates nested directories", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const target = path.join(root, "a", "b", "c");
  const filePath = path.join(target, "value.json");

  await ensureDirectory(target);
  await writeJsonFile(filePath, { ok: true });

  assert.equal(await fileExists(filePath), true);
  assert.deepEqual(await readJsonFile(filePath), { ok: true });
});

test("fileExists returns false for missing files and true for existing files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const filePath = path.join(root, "value.json");

  assert.equal(await fileExists(filePath), false);

  await writeJsonFile(filePath, { ok: true });
  assert.equal(await fileExists(filePath), true);
});

test("readJsonFile returns null for missing files and parses existing ones", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const filePath = path.join(root, "value.json");

  assert.equal(await readJsonFile(filePath), null);

  await writeJsonFile(filePath, { answer: 42 });
  assert.deepEqual(await readJsonFile(filePath), { answer: 42 });
});

test("writeJsonFile writes formatted json and removeFileIfPresent deletes it", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const filePath = path.join(root, "value.json");

  await writeJsonFile(filePath, { answer: 42 });

  const contents = await readFile(filePath, "utf8");
  assert.match(contents, /"answer": 42/);

  await removeFileIfPresent(filePath);
  assert.equal(await readJsonFile(filePath), null);
});

test("fileExists rethrows unexpected filesystem errors", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const directoryPath = path.join(root, "directory");
  await mkdir(directoryPath);

  await assert.rejects(fileExists(directoryPath), /EISDIR/);
});

test("readJsonFile rethrows invalid json content", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "agent-to-agent-home-"));
  const filePath = path.join(root, "broken.json");
  await writeFile(filePath, "{broken\n");

  await assert.rejects(readJsonFile(filePath), /Expected property name|JSON/);
});
