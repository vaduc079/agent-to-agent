import { spawn } from "node:child_process";

export function parseClaudeCodeJsonOutput(output) {
  const lines = output
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    let event;

    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }

    if (event.type === "result" && typeof event.session_id === "string") {
      if (event.is_error === true) {
        const error = new Error(
          `Claude Code returned an error result: ${event.result ?? "unknown error"}`
        );
        error.code = "CLAUDE_CODE_EXEC_FAILED";
        throw error;
      }

      return {
        sessionId: event.session_id,
        response: event.result ?? "",
      };
    }
  }

  throw new Error("Claude Code output did not contain a result message.");
}

function createClaudeCodeCommandError(message, result) {
  const error = new Error(message);
  error.code = "CLAUDE_CODE_EXEC_FAILED";
  error.exitCode = result.exitCode;
  error.stderr = result.stderr;
  error.stdout = result.stdout;
  return error;
}

function runClaudeCodeCommand({ args, cwd, prompt, spawnImpl = spawn }) {
  return new Promise((resolve, reject) => {
    const child = spawnImpl("claude", args, {
      cwd,
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      error.code = error.code ?? "CLAUDE_CODE_EXEC_FAILED";
      reject(error);
    });

    child.on("close", (exitCode) => {
      resolve({ exitCode, stdout, stderr });
    });

    child.stdin.write(prompt);
    child.stdin.end();
  });
}

export class ClaudeCodeAdapter {
  constructor({ spawnImpl } = {}) {
    this.spawnImpl = spawnImpl ?? spawn;
  }

  async startSession({ cwd, prompt }) {
    const result = await runClaudeCodeCommand({
      args: ["-p", "--output-format", "json"],
      cwd,
      prompt,
      spawnImpl: this.spawnImpl,
    });

    if (result.exitCode !== 0) {
      throw createClaudeCodeCommandError("Failed to start Claude Code child session.", result);
    }

    const parsed = parseClaudeCodeJsonOutput(result.stdout);

    return {
      backendSessionId: parsed.sessionId,
      response: parsed.response,
    };
  }

  async resumeSession({ cwd, backendSessionId, prompt }) {
    const result = await runClaudeCodeCommand({
      args: ["-p", "--output-format", "json", "--resume", backendSessionId],
      cwd,
      prompt,
      spawnImpl: this.spawnImpl,
    });

    if (result.exitCode !== 0) {
      throw createClaudeCodeCommandError(
        `Failed to resume Claude Code child session "${backendSessionId}".`,
        result
      );
    }

    const parsed = parseClaudeCodeJsonOutput(result.stdout);

    return {
      backendSessionId: parsed.sessionId,
      response: parsed.response,
    };
  }
}
