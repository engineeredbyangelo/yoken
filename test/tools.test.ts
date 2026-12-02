import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { coreTools } from "../src/tools/index.js";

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
    await tool("write").run({ path: file("a/b/c.txt"), content: "hello" });
    assert.equal(await tool("read").run({ path: file("a/b/c.txt") }), "hello");
  });

  it("edit replaces a unique match", async () => {
    await tool("write").run({ path: file("e.txt"), content: "one two three" });
    await tool("edit").run({ path: file("e.txt"), oldText: "two", newText: "2" });
    assert.equal(readFileSync(file("e.txt"), "utf8"), "one 2 three");
  });

  it("edit refuses zero or multiple matches and leaves the file alone", async () => {
    await tool("write").run({ path: file("d.txt"), content: "x x" });
    assert.match(await tool("edit").run({ path: file("d.txt"), oldText: "x", newText: "y" }), /matched 2 times/);
    assert.match(await tool("edit").run({ path: file("d.txt"), oldText: "z", newText: "y" }), /matched 0 times/);
    assert.equal(readFileSync(file("d.txt"), "utf8"), "x x");
  });

  it("bash returns output, and exit codes on failure", async () => {
    assert.equal((await tool("bash").run({ command: "echo hi" })).trim(), "hi");
    assert.match(await tool("bash").run({ command: "echo oops >&2; exit 3" }), /Exit 3[\s\S]*oops/);
  });
});
