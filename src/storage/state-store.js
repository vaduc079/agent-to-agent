import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { open, readdir, rm } from "node:fs/promises";

import { hashText } from "../lib/hash.js";
import { assertValidChildName } from "../lib/child-name.js";
import {
  ensureDirectory,
  fileExists,
  readJsonFile,
  writeJsonFile,
} from "../lib/json-file.js";

function sortByName(left, right) {
  return left.name.localeCompare(right.name);
}

function createMissingChildError(name) {
  const error = new Error(`Child "${name}" is not registered for the current parent session.`);
  error.code = "CHILD_NOT_FOUND";
  return error;
}

function createDuplicateChildError(name) {
  const error = new Error(`Child "${name}" already exists for the current parent session.`);
  error.code = "CHILD_ALREADY_EXISTS";
  return error;
}

export class StateStore {
  constructor({ homeDir = os.homedir() } = {}) {
    this.homeDir = homeDir;
    this.baseDir = path.join(homeDir, ".agent-to-agent");
  }

  getParentHash(parentContext) {
    const key = [parentContext.backend, parentContext.sessionId, parentContext.cwd].join("|");
    return hashText(key);
  }

  getFallbackCwdHash(cwd) {
    return hashText(cwd);
  }

  getParentsDir() {
    return path.join(this.baseDir, "parents");
  }

  getParentDir(parentContext) {
    return path.join(this.getParentsDir(), this.getParentHash(parentContext));
  }

  getParentFilePath(parentContext) {
    return path.join(this.getParentDir(parentContext), "parent.json");
  }

  getChildrenDir(parentContext) {
    return path.join(this.getParentDir(parentContext), "children");
  }

  getRunsDir(parentContext) {
    return path.join(this.getParentDir(parentContext), "runs");
  }

  getChildFilePath(parentContext, childName) {
    assertValidChildName(childName);
    return path.join(this.getChildrenDir(parentContext), `${childName}.json`);
  }

  getChildLockFilePath(parentContext, childName) {
    assertValidChildName(childName);
    return path.join(this.getChildrenDir(parentContext), `${childName}.lock.json`);
  }

  getFallbackParentsDir() {
    return path.join(this.baseDir, "fallback-parents", "codex");
  }

  getFallbackParentFilePath(cwd) {
    return path.join(this.getFallbackParentsDir(), `${this.getFallbackCwdHash(cwd)}.json`);
  }

  async ensureParentStructure(parentContext) {
    const parentDir = this.getParentDir(parentContext);
    const parentFilePath = this.getParentFilePath(parentContext);
    const existingParent = await readJsonFile(parentFilePath);
    const now = new Date().toISOString();

    const parentRecord = existingParent ?? {
      backend: parentContext.backend,
      sessionId: parentContext.sessionId,
      cwd: parentContext.cwd,
      createdAt: now,
    };

    parentRecord.backend = parentContext.backend;
    parentRecord.sessionId = parentContext.sessionId;
    parentRecord.cwd = parentContext.cwd;
    parentRecord.updatedAt = now;

    await ensureDirectory(parentDir);
    await ensureDirectory(this.getChildrenDir(parentContext));
    await ensureDirectory(this.getRunsDir(parentContext));
    await writeJsonFile(parentFilePath, parentRecord);
  }

  createChildRecord(input) {
    const now = new Date().toISOString();

    return {
      name: input.name,
      label: input.label,
      backend: input.backend ?? "codex",
      status: input.status ?? "idle",
      backendSessionId: input.backendSessionId ?? null,
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? now,
      lastRunAt: input.lastRunAt ?? null,
      lastError: input.lastError ?? null,
      runningPid: input.runningPid ?? null,
      runningStartedAt: input.runningStartedAt ?? null,
    };
  }

  async createChild(parentContext, input) {
    await this.ensureParentStructure(parentContext);

    const childFilePath = this.getChildFilePath(parentContext, input.name);
    const childExists = await fileExists(childFilePath);

    if (childExists) {
      throw createDuplicateChildError(input.name);
    }

    const childRecord = this.createChildRecord(input);
    await writeJsonFile(childFilePath, childRecord);
    return childRecord;
  }

  async getChild(parentContext, childName) {
    await this.ensureParentStructure(parentContext);
    const childFilePath = this.getChildFilePath(parentContext, childName);
    const child = await readJsonFile(childFilePath);

    if (child == null) {
      throw createMissingChildError(childName);
    }

    return child;
  }

  async updateChild(parentContext, childName, updater) {
    const currentChild = await this.getChild(parentContext, childName);
    const nextChild = typeof updater === "function" ? await updater(currentChild) : updater;

    await writeJsonFile(this.getChildFilePath(parentContext, childName), nextChild);
    return nextChild;
  }

  async listChildren(parentContext) {
    await this.ensureParentStructure(parentContext);
    const childrenDir = this.getChildrenDir(parentContext);
    const entries = await readdir(childrenDir, { withFileTypes: true });
    const children = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }

      const child = await readJsonFile(path.join(childrenDir, entry.name));
      if (child != null) {
        children.push(child);
      }
    }

    return children.sort(sortByName);
  }

  async appendRun(parentContext, runRecord) {
    await this.ensureParentStructure(parentContext);
    assertValidChildName(runRecord.childName);

    const safeTimestamp = runRecord.startedAt.replaceAll(":", "-");
    const fileName = `${safeTimestamp}-${runRecord.childName}.json`;
    const filePath = path.join(this.getRunsDir(parentContext), fileName);

    await writeJsonFile(filePath, runRecord);
  }

  async acquireChildLock(parentContext, childName, lockData) {
    await this.ensureParentStructure(parentContext);

    const lockFilePath = this.getChildLockFilePath(parentContext, childName);
    const fileHandle = await open(lockFilePath, "wx", 0o600);

    try {
      const contents = JSON.stringify(lockData, null, 2);
      await fileHandle.writeFile(`${contents}\n`);
    } finally {
      await fileHandle.close();
    }

    return lockFilePath;
  }

  async readChildLock(parentContext, childName) {
    return readJsonFile(this.getChildLockFilePath(parentContext, childName));
  }

  async releaseChildLock(parentContext, childName) {
    await rm(this.getChildLockFilePath(parentContext, childName), { force: true });
  }

  async getOrCreateFallbackParentSession(cwd) {
    const filePath = this.getFallbackParentFilePath(cwd);
    const cwdHash = this.getFallbackCwdHash(cwd);
    const existingRecord = await readJsonFile(filePath);

    if (existingRecord != null) {
      return {
        ...existingRecord,
        cwdHash,
      };
    }

    const now = new Date().toISOString();
    const record = {
      backend: "codex",
      cwd,
      sessionId: randomUUID(),
      createdAt: now,
      updatedAt: now,
    };

    await writeJsonFile(filePath, record);

    return {
      ...record,
      cwdHash,
    };
  }
}
