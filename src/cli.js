#!/usr/bin/env node

import { Command } from "commander";

import { StateStore } from "./storage/state-store.js";
import { ParentContextResolver } from "./services/parent-context-resolver.js";
import { ChildSessionService } from "./services/child-session-service.js";
import { createAdapter } from "./adapters/index.js";
import { assertValidChildName } from "./lib/child-name.js";

async function readPromptFromStdin() {
  if (process.stdin.isTTY) {
    return "";
  }

  let input = "";

  for await (const chunk of process.stdin) {
    input += chunk.toString();
  }

  return input;
}

function assertSupportedBackend(backend) {
  if (backend === "codex" || backend === "claude") {
    return;
  }

  throw new Error(`Unsupported backend "${backend}". Supported backends: codex, claude.`);
}

function formatChildRow(child) {
  const lastRunAt = child.lastRunAt ?? "-";
  const label = child.label ?? "-";
  return `${child.name}\t${child.status}\t${child.backend}\t${label}\t${lastRunAt}`;
}

function createService() {
  const store = new StateStore();
  const parentResolver = new ParentContextResolver();

  return new ChildSessionService({
    store,
    parentResolver,
    adapterFactory: createAdapter,
  });
}

const program = new Command();
program
  .name("agent-to-agent")
  .description("Delegate work from the current parent session to child agent sessions (codex or claude)")
  .showHelpAfterError();

program
  .command("register")
  .description("Register a child agent for the current parent session")
  .argument("<name>", "Unique child name within the current parent session")
  .requiredOption("-l, --label <label>", "Free-form child label used as role/topic metadata")
  .option("-b, --backend <backend>", "Child backend", "codex")
  .action(async (name, options) => {
    assertValidChildName(name);
    assertSupportedBackend(options.backend);

    const service = createService();
    const child = await service.registerChild({
      name,
      label: options.label,
      backend: options.backend,
    });

    process.stdout.write(`Registered child "${child.name}" (${child.label}).\n`);
  });

program
  .command("send")
  .description("Send a prompt to a registered child and wait for the final reply")
  .argument("<name>", "Registered child name")
  .argument("[prompt]", "Prompt text to send. If omitted, the command reads from stdin.")
  .action(async (name, promptArg) => {
    assertValidChildName(name);
    const stdinPrompt = await readPromptFromStdin();
    const hasPromptArg = typeof promptArg === "string";
    const hasStdinPrompt = stdinPrompt.length > 0;

    if (hasPromptArg && hasStdinPrompt) {
      throw new Error("Provide the prompt either as an argument or through stdin, not both.");
    }

    const prompt = hasPromptArg ? promptArg : stdinPrompt;
    if (prompt.length === 0) {
      throw new Error("A prompt is required. Provide it as an argument or pipe it through stdin.");
    }

    const service = createService();
    const result = await service.sendToChild({
      name,
      prompt,
    });

    process.stdout.write(result.response);
    if (!result.response.endsWith("\n")) {
      process.stdout.write("\n");
    }
  });

program
  .command("list")
  .description("List registered children for the current parent session")
  .option("--json", "Print JSON instead of human-readable output")
  .action(async (options) => {
    const service = createService();
    const result = await service.listChildren();

    if (options.json) {
      process.stdout.write(`${JSON.stringify(result.children, null, 2)}\n`);
      return;
    }

    if (result.children.length === 0) {
      process.stdout.write("No child agents are registered for the current parent session.\n");
      return;
    }

    process.stdout.write("name\tstatus\tbackend\tlabel\tlastRunAt\n");
    for (const child of result.children) {
      process.stdout.write(`${formatChildRow(child)}\n`);
    }
  });

async function main() {
  await program.parseAsync(process.argv);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
