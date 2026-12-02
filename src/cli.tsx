#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { render } from "ink";
import { Agent } from "./agent.js";
import { HELP, parseArgs } from "./config.js";
import { allowAll, rememberAlways } from "./permissions.js";
import { createProvider } from "./providers/index.js";
import { SessionLog } from "./session.js";
import { coreTools } from "./tools/index.js";
import type { Approver } from "./types.js";
import { App } from "./ui/App.js";

const SYSTEM = `You are a coding agent running in Yoken, a transparent harness.
Working directory: ${process.cwd()}
Use tools to read, write, edit files and run shell commands. Be concise.`;

/** package.json sits one level above both src/ and dist/. */
function version(): string {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  return pkg.version;
}

function replay(file: string) {
  const c = { dim: "\x1b[2m", cyan: "\x1b[36m", yellow: "\x1b[33m", green: "\x1b[32m", reset: "\x1b[0m" };
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    const { type, data } = JSON.parse(line);
    if (type !== "message") continue;
    const color = data.role === "user" ? c.green : data.role === "tool" ? c.dim : c.cyan;
    console.log(`${color}[${data.role}]${c.reset} ${data.content}`);
    for (const t of data.toolCalls ?? []) console.log(`${c.yellow}  → ${t.name} ${JSON.stringify(t.args)}${c.reset}`);
  }
}

function main() {
  const parsed = parseArgs(process.argv.slice(2), process.env);
  switch (parsed.kind) {
    case "help":
      return console.log(HELP);
    case "version":
      return console.log(version());
    case "error":
      console.error(parsed.message);
      process.exit(1);
    case "replay":
      return replay(parsed.file);
    case "run": {
      const { config } = parsed;
      const provider = createProvider(config);
      const log = new SessionLog();
      // Composition root: the one place where policy and wiring are decided.
      const createAgent = (askHuman: Approver) =>
        new Agent({
          provider,
          tools: coreTools,
          system: SYSTEM,
          log,
          approve: config.yolo ? allowAll : rememberAlways(askHuman),
        });
      const hint = config.fellBackToDemo
        ? "No API key found, so you're in demo mode. Set ANTHROPIC_API_KEY or OPENAI_API_KEY, or run: yoken -p ollama"
        : undefined;
      render(<App createAgent={createAgent} logPath={log.path} yolo={config.yolo} hint={hint} />);
    }
  }
}

try {
  main();
} catch (e: any) {
  console.error(`yoken: ${e.message}`);
  process.exit(1);
}
