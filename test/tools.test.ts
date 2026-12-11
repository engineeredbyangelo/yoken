import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { READ_MAX_CHARS, READ_MAX_LINES, coreTools } from "../src/tools/index.js";

const dir = mkdtempSync(join(tmpdir(), "yoken-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const tool = (name: string) => coreTools.find((t) => t.name === name)!;
const file = (name: string) => join(dir, name);

describe("core tools", () => {
  it("only read is safe; write, edit and bash need approval", () => {
    const risky = coreTools.filter((t) => t.requiresApproval).map((t) => t.name).sort();
    assert.deepEqual(risky, ["bash", "edit", "write"]);
  });

  it("write creates parent folders, read reads it back", async () => {
    // The UI shows a change's diff only after a result starting "Wrote " / "Edited ".
    assert.equal(await tool("write").run({ path: file("a/b/c.txt"), content: "hello" }), `Wrote ${file("a/b/c.txt")}`);
    assert.equal(await tool("read").run({ path: file("a/b/c.txt") }), "hello");
  });

  it("read returns a big file in pieces, with a note on how to continue", async () => {
    writeFileSync(file("big.txt"), Array.from({ length: 5000 }, (_, i) => `line ${i + 1}`).join("\n") + "\n");
    const first = await tool("read").run({ path: file("big.txt") });
    assert.equal(first.split("\n")[READ_MAX_LINES - 1], `line ${READ_MAX_LINES}`);
    assert.match(first, /\[Showing lines 1-2000 of 5000\. Use offset=2001 to continue\.\]$/);
    const last = await tool("read").run({ path: file("big.txt"), offset: 4999 });
    assert.match(last, /^line 4999\nline 5000\n\n\[Showing lines 4999-5000 of 5000\. End of file\.\]$/);
    assert.match(await tool("read").run({ path: file("big.txt"), offset: 9000 }), /past the end .* \(5000 lines\)/);
  });

  it("read caps characters too, even for a single huge line", async () => {
    writeFileSync(file("min.js"), "x".repeat(READ_MAX_CHARS * 2));
    const out = await tool("read").run({ path: file("min.js") });
    assert.ok(out.length < READ_MAX_CHARS + 200);
    assert.match(out, /Line 1 is longer than 50000 characters and was cut\. End of file\.\]$/);
  });

  it("read refuses binary files", async () => {
    writeFileSync(file("bin.dat"), Buffer.from([0x89, 0x50, 0, 1, 2]));
    assert.match(await tool("read").run({ path: file("bin.dat") }), /looks like a binary file \(5 bytes\)/);
  });

  it("edit replaces a unique match", async () => {
    await tool("write").run({ path: file("e.txt"), content: "one two three" });
    assert.equal(await tool("edit").run({ path: file("e.txt"), oldText: "two", newText: "2" }), `Edited ${file("e.txt")}`);
    assert.equal(readFileSync(file("e.txt"), "utf8"), "one 2 three");
  });

  it("edit inserts newText literally, even with $ patterns", async () => {
    await tool("write").run({ path: file("p.js"), content: "const a = 1;" });
    await tool("edit").run({ path: file("p.js"), oldText: "1", newText: "'$&$$$`$'99'" });
    assert.equal(readFileSync(file("p.js"), "utf8"), "const a = '$&$$$`$'99';");
  });

  it("edit rejects an empty oldText", async () => {
    await tool("write").run({ path: file("ab.txt"), content: "ab" });
    assert.match(await tool("edit").run({ path: file("ab.txt"), oldText: "", newText: "Z" }), /must not be empty/);
    assert.equal(readFileSync(file("ab.txt"), "utf8"), "ab");
  });

  it("edit refuses zero or multiple matches and leaves the file alone", async () => {
    await tool("write").run({ path: file("d.txt"), content: "x x" });
    assert.match(await tool("edit").run({ path: file("d.txt"), oldText: "x", newText: "y" }), /matched 2 times/);
    assert.match(await tool("edit").run({ path: file("d.txt"), oldText: "z", newText: "y" }), /matched 0 times/);
    assert.equal(readFileSync(file("d.txt"), "utf8"), "x x");
  });

  it("bash stops the command when the user cancels", async () => {
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(), 100);
    assert.match(await tool("bash").run({ command: "sleep 10" }, controller.signal), /Cancelled by the user/);
    assert.ok(Date.now() - started < 5000, "returned long before the command would have finished");
  });

  it("bash returns output, and exit codes on failure", async () => {
    assert.equal((await tool("bash").run({ command: "echo hi" })).trim(), "hi");
    assert.match(await tool("bash").run({ command: "echo oops >&2; exit 3" }), /Exit 3[\s\S]*oops/);
  });
});
