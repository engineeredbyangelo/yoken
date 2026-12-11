import { exec } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type { ToolDef } from "../types.js";

const sh = promisify(exec);
const str = (description: string) => ({ type: "string", description });
const int = (description: string) => ({ type: "integer", description });

/** Most a single read returns, so one big file can't flood the context window. */
export const READ_MAX_LINES = 2000;
export const READ_MAX_CHARS = 50_000;

/** The four core tools. Each is just: name + description + JSON schema + run(). */
export const coreTools: ToolDef[] = [
  {
    name: "read",
    requiresApproval: false,
    description: `Read a text file. Returns at most ${READ_MAX_LINES} lines or ${READ_MAX_CHARS} characters; use offset and limit to read more.`,
    parameters: {
      type: "object",
      properties: {
        path: str("File path"),
        offset: int("First line to read, starting at 1 (default 1)"),
        limit: int(`Number of lines to read (default and max ${READ_MAX_LINES})`),
      },
      required: ["path"],
    },
    run: async ({ path, offset, limit }) => readSlice(String(path), Number(offset ?? 1), Number(limit ?? READ_MAX_LINES)),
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
    run: async ({ command }, signal) => {
      try {
        const { stdout, stderr } = await sh(String(command), { timeout: 120_000, maxBuffer: 10_000_000, signal });
        return (stdout + stderr).slice(-20_000) || "(no output)";
      } catch (e: any) {
        if (e.name === "AbortError") return "Cancelled by the user before the command finished.";
        return `Exit ${e.code ?? "?"}\n${(e.stdout ?? "") + (e.stderr ?? e.message)}`.slice(-20_000);
      }
    },
  },
];

/**
 * Reads part of a file: from line `offset`, at most `limit` lines and READ_MAX_CHARS characters.
 * A small file comes back exactly as it is. Anything cut short ends with a note that says
 * what was shown and how to read on, so the model never mistakes part of a file for all of it.
 */
async function readSlice(path: string, offset: number, limit: number): Promise<string> {
  const buf = await readFile(path);
  // A NUL byte almost never appears in text; sending binary would only waste tokens.
  if (buf.subarray(0, 8000).includes(0)) return `Error: ${path} looks like a binary file (${buf.length} bytes), not shown.`;

  const lines = buf.toString("utf8").split("\n");
  const total = lines.at(-1) === "" ? lines.length - 1 : lines.length;
  const start = Math.max(1, Math.floor(offset) || 1);
  const max = Math.min(Math.max(1, Math.floor(limit) || READ_MAX_LINES), READ_MAX_LINES);
  if (start > Math.max(total, 1)) return `Error: offset ${start} is past the end of ${path} (${total} lines).`;

  let out = "";
  let end = start - 1; // last line included
  let cutLine = false;
  while (end < total && end - start + 1 < max) {
    const line = lines[end] + (end < lines.length - 1 ? "\n" : "");
    if (out.length + line.length > READ_MAX_CHARS) {
      // A single huge line (e.g. minified code): show its start rather than nothing.
      if (!out) [out, cutLine, end] = [line.slice(0, READ_MAX_CHARS), true, end + 1];
      break;
    }
    out += line;
    end++;
  }

  if (start === 1 && end >= total && !cutLine) return out;
  const notes = [`[Showing lines ${start}-${end} of ${total}.`];
  if (cutLine) notes.push(`Line ${end} is longer than ${READ_MAX_CHARS} characters and was cut.`);
  notes.push(end < total ? `Use offset=${end + 1} to continue.]` : "End of file.]");
  return `${out}${out.endsWith("\n") ? "" : "\n"}\n${notes.join(" ")}`;
}
