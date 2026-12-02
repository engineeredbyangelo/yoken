import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COMMANDS, findCommand, matchCommands } from "../src/commands.js";

const names = (cs: { name: string }[]) => cs.map((c) => c.name);

describe("slash commands", () => {
  it("'/' lists every command", () => {
    assert.deepEqual(names(matchCommands("/")), names(COMMANDS));
  });

  it("matches by prefix, case-insensitively", () => {
    assert.deepEqual(names(matchCommands("/c")), ["context", "cost", "clear"]);
    assert.deepEqual(names(matchCommands("/HE")), ["help"]);
  });

  it("shows no hints for normal text or once arguments start", () => {
    assert.deepEqual(matchCommands("hello"), []);
    assert.deepEqual(matchCommands("/help me"), []);
  });

  it("finds exact commands only", () => {
    assert.equal(findCommand("/cost")?.name, "cost");
    assert.equal(findCommand(" /COST ")?.name, "cost");
    assert.equal(findCommand("/co"), undefined);
  });

  it("every command has a unique name and a description", () => {
    assert.equal(new Set(names(COMMANDS)).size, COMMANDS.length);
    for (const c of COMMANDS) assert.ok(c.description.length > 0, `/${c.name} needs a description`);
  });
});
