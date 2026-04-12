import path from "node:path";

import { hashText } from "../lib/hash.js";
import { StateStore } from "../storage/state-store.js";

export class ParentContextResolver {
  constructor({ homeDir } = {}) {
    this.store = new StateStore({ homeDir });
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

    const fallback = await this.store.getOrCreateFallbackParentSession(resolvedCwd);

    return {
      backend: fallback.backend,
      sessionId: fallback.sessionId,
      cwd: resolvedCwd,
      cwdHash: fallback.cwdHash,
      source: "local-fallback",
    };
  }
}
