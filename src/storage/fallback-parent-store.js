import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { hashText } from "../lib/hash.js";
import { readJsonFile, writeJsonFile } from "../lib/json-file.js";

export class FallbackParentStore {
  constructor({ homeDir = os.homedir() } = {}) {
    this.baseDir = path.join(homeDir, ".agent-to-agent", "fallback-parents", "codex");
  }

  getCwdHash(cwd) {
    return hashText(cwd);
  }

  getFilePath(cwd) {
    return path.join(this.baseDir, `${this.getCwdHash(cwd)}.json`);
  }

  async getOrCreate(cwd) {
    const filePath = this.getFilePath(cwd);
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
