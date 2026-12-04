import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseToolArgs } from "../src/providers/toolArgs.js";

describe("parseToolArgs", () => {
  it("parses a JSON object", () => {
    assert.deepEqual(parseToolArgs('{"path":"a.ts"}'), { args: { path: "a.ts" } });
  });

  it("treats empty input as no arguments", () => {
    assert.deepEqual(parseToolArgs("  "), { args: {} });
  });

  it("flags broken JSON and non-objects instead of throwing", () => {
    for (const raw of ['{"path": "a', "[1,2]", "42", "null"]) {
      const r = parseToolArgs(raw);
      assert.deepEqual(r.args, {});
      assert.ok(r.invalidArgs, `expected invalidArgs for ${raw}`);
    }
  });

  it("shortens very long input in the error", () => {
    const r = parseToolArgs("{" + "x".repeat(500));
    assert.ok(r.invalidArgs!.length < 320);
  });
});
