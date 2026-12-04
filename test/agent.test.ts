import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Agent } from "../src/agent.js";
import { allowAll, rememberAlways } from "../src/permissions.js";
import type { Approver, Decision, Message } from "../src/types.js";
import { fakeTool, memoryLog, scriptedProvider } from "./helpers.js";

function setup(turns: Parameters<typeof scriptedProvider>[0], approve: Approver = allowAll) {
  const read = fakeTool("read", false);
  const bash = fakeTool("bash", true);
  const write = fakeTool("write", true);
  const { provider, seen } = scriptedProvider(turns, "ok");
  const { log, events } = memoryLog();
  const agent = new Agent({ provider, tools: [read.tool, bash.tool, write.tool], system: "sys", log, approve });
  return { agent, read, bash, write, seen, events };
}

const toolResults = (agent: Agent) => agent.messages.filter((m) => m.role === "tool").map((m) => m.content);

describe("Agent loop", () => {
  it("stops when the model answers without tool calls", async () => {
    const { agent } = setup([[]]);
    await agent.send("hi");
    assert.deepEqual(agent.messages.map((m) => m.role), ["user", "assistant"]);
  });

  it("runs tools and feeds results back to the model", async () => {
    const { agent, read, seen } = setup([[{ name: "read" }], []]);
    await agent.send("go");
    assert.equal(read.calls.length, 1);
    assert.equal(seen.length, 2);
    assert.equal(seen[1].at(-1)?.role, "tool", "second request should include the tool result");
  });

  it("logs each message once and requests without the repeated history", async () => {
    const { log, events } = memoryLog();
    const provider = {
      name: "p",
      model: "m",
      complete: async (system: string, messages: Message[]) => ({
        message: { role: "assistant" as const, content: "hi" },
        usage: { inputTokens: 1, outputTokens: 1 },
        rawRequest: { model: "m", system, messages: [...messages], max_tokens: 10 },
      }),
    };
    const agent = new Agent({ provider, tools: [], system: "sys", log, approve: allowAll });
    await agent.send("one");
    await agent.send("two");

    const requests = events.filter((e) => e.type === "request").map((e) => e.data);
    assert.deepEqual(requests, [
      { model: "m", system: "sys", max_tokens: 10, messageCount: 1 },
      { model: "m", system: "sys", max_tokens: 10, messageCount: 3 },
    ]);
    assert.equal(events.filter((e) => e.type === "message").length, 4);
  });

  it("totals token usage across turns", async () => {
    const { agent } = setup([[{ name: "read" }], []]);
    await agent.send("go");
    assert.deepEqual(agent.total, { inputTokens: 20, outputTokens: 10 });
  });

  it("errors instead of stopping silently when the step limit is hit", async () => {
    const endless = Array.from({ length: 60 }, () => [{ name: "read" }]);
    const { agent, read } = setup(endless);
    await assert.rejects(agent.send("go"), /Stopped after 50 steps/);
    assert.equal(read.calls.length, 50);
  });

  it("reports unknown tools and tool errors to the model instead of crashing", async () => {
    const boom = fakeTool("boom", false, async () => {
      throw new Error("disk full");
    });
    const { provider } = scriptedProvider([[{ name: "nope" }, { name: "boom" }], []]);
    const agent = new Agent({ provider, tools: [boom.tool], system: "", log: memoryLog().log, approve: allowAll });
    await agent.send("go");
    assert.deepEqual(toolResults(agent), ["Error: unknown tool nope", "Error: disk full"]);
  });
});

describe("Approvals", () => {
  it("does not run or ask about a call with invalid JSON args, and tells the model", async () => {
    const asked: string[] = [];
    const { agent, bash } = setup([[{ name: "bash", invalidArgs: "Unexpected end of JSON input" }], []], async (c) => (asked.push(c.name), "allow"));
    await agent.send("go");
    assert.equal(bash.calls.length, 0);
    assert.deepEqual(asked, []);
    assert.match(toolResults(agent)[0], /invalid JSON arguments for bash.*Call the tool again/);
  });

  it("never asks for safe tools", async () => {
    const asked: string[] = [];
    const { agent, read } = setup([[{ name: "read" }], []], async (c) => (asked.push(c.name), "allow"));
    await agent.send("go");
    assert.deepEqual(asked, []);
    assert.equal(read.calls.length, 1);
  });

  it("does not run a denied tool and tells the model", async () => {
    const { agent, bash, events } = setup([[{ name: "bash" }], []], async () => "deny");
    await agent.send("go");
    assert.equal(bash.calls.length, 0);
    assert.match(toolResults(agent)[0], /denied/);
    assert.ok(events.some((e) => e.type === "approval"), "decision should be logged");
  });

  it("'always' auto-approves that tool for the rest of the session", async () => {
    const asked: string[] = [];
    const answers: Decision[] = ["always", "deny"];
    const human: Approver = async (c) => (asked.push(c.name), answers.shift()!);
    const { agent, bash, write } = setup([[{ name: "bash" }, { name: "bash" }, { name: "write" }], [{ name: "bash" }], []], rememberAlways(human));
    await agent.send("go");
    assert.deepEqual(asked, ["bash", "write"]);
    assert.equal(bash.calls.length, 3);
    assert.equal(write.calls.length, 0);
  });
});
