import { exec } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type { ToolDef } from "../types.js";

const sh = promisify(exec);
const str = (description: string) => ({ type: "string", description });

/** The four core tools. Each is just: name + description + JSON schema + run(). */
export const coreTools: ToolDef[] = [
  {
    name: "read",
    requiresApproval: false,
    description: "Read a text file.",
    parameters: { type: "object", properties: { path: str("File path") }, required: ["path"] },
    run: async ({ path }) => readFile(String(path), "utf8"),
  },
  {
    name: "write",
    requiresApproval: true,
    description: "Create or overwrite a file.",
    parameters: {
      type: "object",
      properties: { path: str("File path"), content: str("Full file content") },
      required: ["path", "content"],
    },
    run: async ({ path, content }) => {
      await mkdir(dirname(String(path)), { recursive: true });
      await writeFile(String(path), String(content));
      return `Wrote ${path}`;
    },
  },
  {
    name: "edit",
    requiresApproval: true,
    description: "Replace an exact, unique snippet of text in a file.",
    parameters: {
      type: "object",
      properties: { path: str("File path"), oldText: str("Exact text to find"), newText: str("Replacement") },
      required: ["path", "oldText", "newText"],
    },
    run: async ({ path, oldText, newText }) => {
      const find = String(oldText);
      if (!find) return "Error: oldText must not be empty";
      const src = await readFile(String(path), "utf8");
      const count = src.split(find).length - 1;
      if (count !== 1) return `Error: oldText matched ${count} times (must be exactly 1)`;
      // A function replacement is inserted literally; a string would expand patterns like "$&".
      await writeFile(String(path), src.replace(find, () => String(newText)));
      return `Edited ${path}`;
    },
  },
  {
    name: "bash",
    requiresApproval: true,
    description: "Run a shell command and return stdout/stderr.",
    parameters: { type: "object", properties: { command: str("Shell command") }, required: ["command"] },
    run: async ({ command }) => {
      try {
        const { stdout, stderr } = await sh(String(command), { timeout: 120_000, maxBuffer: 10_000_000 });
        return (stdout + stderr).slice(-20_000) || "(no output)";
      } catch (e: any) {
        return `Exit ${e.code ?? "?"}\n${(e.stdout ?? "") + (e.stderr ?? e.message)}`.slice(-20_000);
      }
    },
  },
];
