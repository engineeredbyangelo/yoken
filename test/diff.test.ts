import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { diffLines, editPreview, hunks, previewChange, writePreview } from "../src/diff.js";

const dir = mkdtempSync(join(tmpdir(), "yoken-diff-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const show = (d: ReturnType<typeof diffLines>) => d.map((l) => (l.kind === "gap" ? `~${l.count}` : l.kind + l.text));

describe("diffLines", () => {
  it("marks changed, added and removed lines", () => {
    assert.deepEqual(show(diffLines(["a", "b", "c", "d"], ["a", "B", "c", "d", "e"])), [" a", "-b", "+B", " c", " d", "+e"]);
  });

  it("handles empty sides", () => {
    assert.deepEqual(show(diffLines([], ["x"])), ["+x"]);
    assert.deepEqual(show(diffLines(["x"], [])), ["-x"]);
  });

  it("finds moved-around lines with the common subsequence", () => {
    assert.deepEqual(show(diffLines(["a", "x", "b", "y", "c"], ["a", "b", "c"])), [" a", "-x", " b", "-y", " c"]);
  });
});

describe("hunks", () => {
  it("keeps one line of context and folds the rest into gaps", () => {
    const lines = Array.from({ length: 10 }, (_, i) => `l${i}`);
    const changed = [...lines];
    changed[5] = "CHANGED";
    assert.deepEqual(show(hunks(diffLines(lines, changed))), ["~4", " l4", "-l5", "+CHANGED", " l6", "~3"]);
  });
});

describe("writePreview", () => {
  it("describes a new file", () => {
    const p = writePreview(join(dir, "new.txt"), "a\nb\n");
    assert.equal(p.summary, "new file, 2 lines");
    assert.equal(p.isNew, true);
    assert.deepEqual(show(p.lines), ["+a", "+b"]);
  });

  it("shows an overwrite as a diff and warns about a removed final newline", () => {
    const path = join(dir, "old.txt");
    writeFileSync(path, "one\ntwo\nthree\n");
    const p = writePreview(path, "one\n2\nthree");
    assert.equal(p.summary, "overwrites file: +1 -1 lines, removes the final newline");
    assert.deepEqual(show(p.lines), [" one", "-two", "+2", " three"]);
  });

  it("says when nothing changes", () => {
    const path = join(dir, "same.txt");
    writeFileSync(path, "same\n");
    assert.equal(writePreview(path, "same\n").summary, "no changes (same content)");
  });
});

describe("editPreview", () => {
  const path = join(dir, "edit.txt");

  it("shows an edit as a diff of the file, with context", () => {
    writeFileSync(path, "a\nb\nc\nd\ne\nf\n");
    const p = editPreview(path, "d", "D");
    assert.equal(p.summary, "edits file: +1 -1 lines");
    assert.deepEqual(show(p.lines), ["~2", " c", "-d", "+D", " e", "~1"]);
  });

  it("inserts the replacement literally, like the edit tool", () => {
    writeFileSync(path, "x\n");
    assert.deepEqual(show(editPreview(path, "x", "$&$&").lines), ["-x", "+$&$&"]);
  });

  it("says why an edit will fail instead of showing a diff", () => {
    writeFileSync(path, "dup\ndup\n");
    assert.match(editPreview(path, "dup", "x").summary, /will fail: .* found 2 times/);
    assert.match(editPreview(path, "missing", "x").summary, /found 0 times/);
    assert.match(editPreview(join(dir, "nope.txt"), "a", "b").summary, /can't read file \(ENOENT\)/);
  });
});

describe("previewChange", () => {
  it("previews write and edit, and nothing for other tools", () => {
    writeFileSync(join(dir, "p.txt"), "old\n");
    assert.equal(previewChange("write", { path: join(dir, "p.txt"), content: "new\n" })?.summary, "overwrites file: +1 -1 lines");
    assert.equal(previewChange("edit", { path: join(dir, "p.txt"), oldText: "old", newText: "new" })?.summary, "edits file: +1 -1 lines");
    assert.equal(previewChange("bash", { command: "ls" }), null);
    assert.equal(previewChange("read", { path: join(dir, "p.txt") }), null);
  });
});
