import os from "node:os";
import path from "node:path";

import { hashText } from "../lib/hash.js";
import { readJsonFile } from "../lib/json-file.js";
import { FallbackParentStore } from "../storage/fallback-parent-store.js";
import { getAncestorPids } from "../lib/process-inspector.js";

export class ParentContextResolver {
  constructor({ homeDir } = {}) {
    this.homeDir = homeDir;
    this.fallbackStore = new FallbackParentStore({ homeDir });
  }

  async resolve({ cwd = process.cwd(), env = process.env, ppid = process.ppid } = {}) {
    const resolvedCwd = path.resolve(cwd);
    const codexThreadId = env.CODEX_THREAD_ID;
    const cwdHash = hashText(resolvedCwd);

    if (codexThreadId != null && codexThreadId.length > 0) {
      return {
        backend: "codex",
        sessionId: codexThreadId,
        cwd: resolvedCwd,
        cwdHash,
        source: "codex-env",
      };
    }

    if (env.CLAUDECODE === "1") {
      const sessionFile = await this.findClaudeSessionFile({ ppid });
      if (sessionFile != null) {
        return {
          backend: "claude",
          sessionId: sessionFile.sessionId,
          cwd: resolvedCwd,
          cwdHash,
          source: "claude-session-file",
        };
      }

      const fallback = await this.fallbackStore.getOrCreate(resolvedCwd, "claude");
      return {
        backend: "claude",
        sessionId: fallback.sessionId,
        cwd: resolvedCwd,
        cwdHash: fallback.cwdHash,
        source: "local-fallback",
      };
    }

    const fallback = await this.fallbackStore.getOrCreate(resolvedCwd, "codex");

    return {
      backend: fallback.backend,
      sessionId: fallback.sessionId,
      cwd: resolvedCwd,
      cwdHash: fallback.cwdHash,
      source: "local-fallback",
    };
  }

  async findClaudeSessionFile({ ppid = process.ppid } = {}) {
    const homeDir = this.homeDir ?? os.homedir();
    const pids = await getAncestorPids(ppid);

    for (const pid of pids) {
      const filePath = path.join(homeDir, ".claude", "sessions", `${pid}.json`);
      const record = await readJsonFile(filePath);
      if (record != null && typeof record.sessionId === "string") {
        return record;
      }
    }

    return null;
  }
}
