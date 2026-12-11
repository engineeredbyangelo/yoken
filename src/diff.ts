import { existsSync, readFileSync } from "node:fs";

/** One line of a diff: unchanged, removed, added, or a gap of unchanged lines that was left out. */
export type DiffLine = { kind: " " | "-" | "+"; text: string } | { kind: "gap"; count: number };

/** Unchanged lines shown around each change. */
const CONTEXT = 1;
/** Above this many cells the exact diff is too slow; show "all removed, all added" instead. */
const MAX_CELLS = 4_000_000;

/**
 * Line diff of a → b. Common start and end are trimmed first, then the middle is
 * diffed with a longest-common-subsequence table. Plain and small on purpose.
 */
export function diffLines(a: string[], b: string[]): DiffLine[] {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;

  const x = a.slice(pre, a.length - suf);
  const y = b.slice(pre, b.length - suf);
  const same = (s: string[]) => s.map((text) => ({ kind: " " as const, text }));
  return [...same(a.slice(0, pre)), ...middle(x, y), ...same(a.slice(a.length - suf))];
}

function middle(x: string[], y: string[]): DiffLine[] {
  const del = x.map((text) => ({ kind: "-" as const, text }));
  const add = y.map((text) => ({ kind: "+" as const, text }));
  if (!x.length || !y.length || (x.length + 1) * (y.length + 1) > MAX_CELLS) return [...del, ...add];

  // lcs[i][j] = length of the longest common subsequence of x[i..] and y[j..]
  const w = y.length + 1;
  const lcs = new Uint32Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      lcs[i * w + j] = x[i] === y[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      out.push({ kind: " ", text: x[i] });
      i++;
      j++;
    } else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) out.push(del[i++]);
    else out.push(add[j++]);
  }
  return [...out, ...del.slice(i), ...add.slice(j)];
}

/** Keeps only changed lines plus CONTEXT lines around them; the rest collapse into gaps. */
export function hunks(diff: DiffLine[]): DiffLine[] {
  const changed = diff.map((d) => d.kind === "-" || d.kind === "+");
  const keep = diff.map((_, i) => changed.slice(Math.max(0, i - CONTEXT), i + CONTEXT + 1).some(Boolean));
  const out: DiffLine[] = [];
  diff.forEach((d, i) => {
    if (keep[i]) return out.push(d);
    const last = out.at(-1);
    if (last?.kind === "gap") last.count++;
    else out.push({ kind: "gap", count: 1 });
  });
  return out;
}

export interface FilePreview {
  /** One-line summary, e.g. "new file, 12 lines" or "overwrites file: +3 -1 lines". */
  summary: string;
  lines: DiffLine[];
  /** True when the file does not exist yet. */
  isNew?: boolean;
}

const split = (s: string) => (s === "" ? [] : s.replace(/\n$/, "").split("\n"));

function readOld(path: string): string | { error: string } {
  try {
    return readFileSync(path, "utf8");
  } catch (e: any) {
    return { error: e.code ?? e.message };
  }
}

/** Diff of old → next file content, with a summary that starts with `verb`. */
function changePreview(verb: string, old: string, next: string): FilePreview {
  if (old === next) return { summary: "no changes (same content)", lines: [] };
  const diff = diffLines(split(old), split(next));
  const added = diff.filter((d) => d.kind === "+").length;
  const removed = diff.filter((d) => d.kind === "-").length;
  const parts = [`${verb}: +${added} -${removed} lines`];
  if (old.endsWith("\n") && next && !next.endsWith("\n")) parts.push("removes the final newline");
  if (!old.endsWith("\n") && next.endsWith("\n")) parts.push("adds a final newline");
  return { summary: parts.join(", "), lines: hunks(diff) };
}

/** What a `write` call would do to the file at `path`: create it, or change it (as a diff). */
export function writePreview(path: string, content: string): FilePreview {
  if (!existsSync(path)) {
    const lines = split(content);
    return { summary: `new file, ${lines.length} lines`, lines: lines.map((text) => ({ kind: "+", text })), isNew: true };
  }
  const old = readOld(path);
  if (typeof old !== "string") return { summary: `overwrites a file it can't read (${old.error})`, lines: [] };
  return changePreview("overwrites file", old, content);
}

/**
 * What an `edit` call would do, as a diff of the whole file with context lines.
 * Mirrors the edit tool's rule (oldText must match exactly once); otherwise it says why it will fail.
 */
export function editPreview(path: string, oldText: string, newText: string): FilePreview {
  const old = readOld(path);
  if (typeof old !== "string") return { summary: `can't read file (${old.error})`, lines: [] };
  const count = oldText ? old.split(oldText).length - 1 : 0;
  if (count !== 1) return { summary: `will fail: text to replace found ${count} times (must be exactly 1)`, lines: [] };
  return changePreview("edits file", old, old.replace(oldText, () => newText));
}

/** The file change a tool call would make, or null for tools that don't change files. */
export function previewChange(tool: string, args: Record<string, unknown>): FilePreview | null {
  const s = (k: string) => String(args[k] ?? "");
  if (tool === "write") return writePreview(s("path"), s("content"));
  if (tool === "edit") return editPreview(s("path"), s("oldText"), s("newText"));
  return null;
}
