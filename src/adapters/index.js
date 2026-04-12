import { CodexAdapter } from "./codex.js";
import { ClaudeCodeAdapter } from "./claude-code.js";

export function createAdapter(backend) {
  if (backend === "codex") {
    return new CodexAdapter();
  }

  if (backend === "claude") {
    return new ClaudeCodeAdapter();
  }

  throw new Error(`Unknown backend "${backend}". Supported backends: codex, claude.`);
}
