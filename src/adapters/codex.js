import { spawn } from "node:child_process";

function extractAgentMessageText(item) {
  if (typeof item?.text === "string") {
    return item.text;
  }

  if (!Array.isArray(item?.content)) {
    return null;
  }

  const textParts = item.content
    .map((part) => part?.text ?? null)
    .filter((part) => typeof part === "string");

  if (textParts.length === 0) {
    return null;
  }

  return textParts.join("");
}

export function parseCodexJsonLines(output) {
  const lines = output
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  let threadId = null;
  let response = null;

  for (const line of lines) {
    let event;

    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }

    if (event.type === "thread.started" && typeof event.thread_id === "string") {
      threadId = event.thread_id;
    }

    const isCompletedAgentMessage =
      event.type === "item.completed" &&
      event.item?.type === "agent_message";

    if (!isCompletedAgentMessage) {
      continue;
    }

    const text = extractAgentMessageText(event.item);
    if (typeof text === "string") {
      response = text;
    }
  }

  if (threadId == null) {
    throw new Error("Codex output did not contain a thread id.");
  }

  if (response == null) {
    throw new Error("Codex output did not contain a completed agent message.");
  }

  return {
    threadId,
    response,
  };
}

function createCodexCommandError(message, result) {
  const error = new Error(message);
  error.code = "CODEX_EXEC_FAILED";
  error.exitCode = result.exitCode;
  error.stderr = result.stderr;
  error.stdout = result.stdout;
  return error;
}

function runCodexCommand({ args, cwd, prompt, spawnImpl = spawn }) {
  return new Promise((resolve, reject) => {
    const child = spawnImpl("codex", args, {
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
      error.code = error.code ?? "CODEX_EXEC_FAILED";
      reject(error);
    });

    child.on("close", (exitCode) => {
      resolve({
        exitCode,
        stdout,
        stderr,
      });
    });

    child.stdin.write(prompt);
    child.stdin.end();
  });
}

export class CodexAdapter {
  constructor({ spawnImpl } = {}) {
    this.spawnImpl = spawnImpl ?? spawn;
  }

  async startSession({ cwd, prompt }) {
    const result = await runCodexCommand({
      args: ["exec", "--json", "--skip-git-repo-check", "-"],
      cwd,
      prompt,
      spawnImpl: this.spawnImpl,
    });

    if (result.exitCode !== 0) {
      throw createCodexCommandError("Failed to start Codex child session.", result);
    }

    const parsed = parseCodexJsonLines(result.stdout);

    return {
      backendSessionId: parsed.threadId,
      response: parsed.response,
    };
  }

  async resumeSession({ cwd, backendSessionId, prompt }) {
    const result = await runCodexCommand({
      args: ["exec", "resume", "--json", "--skip-git-repo-check", backendSessionId, "-"],
      cwd,
      prompt,
      spawnImpl: this.spawnImpl,
    });

    if (result.exitCode !== 0) {
      throw createCodexCommandError(
        `Failed to resume Codex child session "${backendSessionId}".`,
        result
      );
    }

    const parsed = parseCodexJsonLines(result.stdout);

    return {
      backendSessionId: parsed.threadId,
      response: parsed.response,
    };
  }
}
