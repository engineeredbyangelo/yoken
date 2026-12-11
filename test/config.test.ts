import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseArgs } from "../src/config.js";

const run = (argv: string[], env: NodeJS.ProcessEnv = {}) => {
  const r = parseArgs(argv, env);
  assert.equal(r.kind, "run");
  return (r as Extract<typeof r, { kind: "run" }>).config;
};

describe("parseArgs", () => {
  it("falls back to the demo when no key is set", () => {
    assert.deepEqual(run([]), { provider: "demo", model: undefined, yolo: false, fellBackToDemo: true });
  });

  it("detects Anthropic, then OpenAI, then OpenRouter, from API keys", () => {
    assert.equal(run([], { ANTHROPIC_API_KEY: "k", OPENAI_API_KEY: "k" }).provider, "anthropic");
    assert.equal(run([], { OPENAI_API_KEY: "k", OPENROUTER_API_KEY: "k" }).provider, "openai");
    const c = run([], { OPENROUTER_API_KEY: "k" });
    assert.equal(c.provider, "openrouter");
    assert.equal(c.fellBackToDemo, false);
  });

  it("lets --provider override env and key detection", () => {
    const c = run(["-p", "ollama"], { YOKEN_PROVIDER: "openai", ANTHROPIC_API_KEY: "k" });
    assert.equal(c.provider, "ollama");
    assert.equal(c.fellBackToDemo, false);
  });

  it("reads YOKEN_PROVIDER and YOKEN_MODEL", () => {
    const c = run([], { YOKEN_PROVIDER: "ollama", YOKEN_MODEL: "llama3" });
    assert.equal(c.provider, "ollama");
    assert.equal(c.model, "llama3");
  });

  it("parses --model and --yolo", () => {
    const c = run(["--yolo", "--model", "gpt-4o"]);
    assert.equal(c.yolo, true);
    assert.equal(c.model, "gpt-4o");
  });

  it("handles help, version and replay", () => {
    assert.equal(parseArgs(["-h"], {}).kind, "help");
    assert.equal(parseArgs(["--version"], {}).kind, "version");
    assert.deepEqual(parseArgs(["replay", "s.jsonl"], {}), { kind: "replay", file: "s.jsonl" });
  });

  it("returns readable errors for bad input", () => {
    for (const argv of [["-p", "nope"], ["--bogus"], ["replay"], ["dance"], ["-p"], ["-m"], ["-p", "--yolo"]]) {
      const r = parseArgs(argv, {});
      assert.equal(r.kind, "error", `expected error for ${argv.join(" ")}`);
    }
  });
});
