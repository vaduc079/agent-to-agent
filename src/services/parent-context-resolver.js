import path from "node:path";

import { hashText } from "../lib/hash.js";
import { FallbackParentStore } from "../storage/fallback-parent-store.js";

export class ParentContextResolver {
  constructor({ homeDir } = {}) {
    this.fallbackStore = new FallbackParentStore({ homeDir });
  }

  async resolve({ cwd = process.cwd(), env = process.env } = {}) {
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

    const fallback = await this.fallbackStore.getOrCreate(resolvedCwd);

    return {
      backend: fallback.backend,
      sessionId: fallback.sessionId,
      cwd: resolvedCwd,
      cwdHash: fallback.cwdHash,
      source: "local-fallback",
    };
  }
}
