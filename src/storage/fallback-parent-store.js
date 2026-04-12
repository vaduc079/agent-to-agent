import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { hashText } from "../lib/hash.js";
import { readJsonFile, writeJsonFile } from "../lib/json-file.js";

export class FallbackParentStore {
  constructor({ homeDir = os.homedir() } = {}) {
    this.homeDir = homeDir;
  }

  getBaseDir(backend) {
    return path.join(this.homeDir, ".agent-to-agent", "fallback-parents", backend);
  }

  getCwdHash(cwd) {
    return hashText(cwd);
  }

  getFilePath(cwd, backend) {
    return path.join(this.getBaseDir(backend), `${this.getCwdHash(cwd)}.json`);
  }

  async getOrCreate(cwd, backend = "codex") {
    const filePath = this.getFilePath(cwd, backend);
    const cwdHash = this.getCwdHash(cwd);
    const existingRecord = await readJsonFile(filePath);

    if (existingRecord != null) {
      return {
        ...existingRecord,
        cwdHash,
      };
    }

    const now = new Date().toISOString();
    const record = {
      backend,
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
