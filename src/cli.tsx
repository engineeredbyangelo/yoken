#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { render } from "ink";
import { Agent } from "./agent.js";
import { HELP, parseArgs } from "./config.js";
import { allowAll, rememberAlways } from "./permissions.js";
import { createProvider } from "./providers/index.js";
import { formatReplay } from "./replay.js";
import { SessionLog } from "./session.js";
import { coreTools } from "./tools/index.js";
import type { Approver } from "./types.js";
import { App } from "./ui/App.js";
import { VERSION } from "./version.js";

const SYSTEM = `You are a coding agent running in Yoken, a transparent harness.
Working directory: ${process.cwd()}
Use tools to read, write, edit files and run shell commands. Be concise.`;

function main() {
  const parsed = parseArgs(process.argv.slice(2), process.env);
  switch (parsed.kind) {
    case "help":
      return console.log(HELP);
    case "version":
      return console.log(VERSION);
    case "error":
      console.error(parsed.message);
      process.exit(1);
    case "replay":
      return console.log(formatReplay(readFileSync(parsed.file, "utf8")).join("\n"));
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
      const welcome = {
        version: VERSION,
        provider: provider.name,
        model: provider.model,
        cwd: process.cwd(),
        logPath: log.path,
        yolo: config.yolo,
        demoFallback: config.fellBackToDemo,
      };
      render(<App createAgent={createAgent} welcome={welcome} />);
    }
  }
}

try {
  main();
} catch (e: any) {
  console.error(`yoken: ${e.message}`);
  process.exit(1);
}
