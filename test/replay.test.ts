import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatReplay } from "../src/replay.js";

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const log = [
  { type: "request", data: { model: "m" } },
  { type: "message", data: { role: "user", content: "list files" } },
  { type: "message", data: { role: "assistant", content: "", reasoning: "list them", toolCalls: [{ id: "1", name: "bash", args: { command: "ls" } }] } },
  { type: "approval", data: { tool: "bash", decision: "allow" } },
  { type: "message", data: { role: "tool", content: "a.ts", toolCallId: "1" } },
].map((e) => JSON.stringify(e)).join("\n") + "\n";

describe("formatReplay", () => {
  it("shows messages and tool calls in order, skipping other events", () => {
    assert.deepEqual(formatReplay(log).map(strip), [
      "[user] list files",
      "[reasoning] list them",
      "[assistant] ",
      '  → bash {"command":"ls"}',
      "[tool] a.ts",
    ]);
  });
});
