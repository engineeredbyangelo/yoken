import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Agent, CUT_OFF_REPLY, DENIED, SKIPPED } from "../src/agent.js";
import { CancelledError } from "../src/providers/stream.js";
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

  it("errors instead of stopping silently when a reply is cut off at the output limit", async () => {
    const provider = {
      name: "p",
      model: "m",
      complete: async () => ({
        message: { role: "assistant" as const, content: "\n\n" },
        usage: { inputTokens: 0, outputTokens: 4096 },
        rawRequest: {},
        cutOff: true,
      }),
    };
    const texts: string[] = [];
    const agent = new Agent({ provider, tools: [], system: "", log: memoryLog().log, approve: allowAll });
    await assert.rejects(agent.send("big job", { onText: (t) => texts.push(t) }), { message: CUT_OFF_REPLY });
    assert.deepEqual(texts, [], "a blank reply is not shown as an empty message");
    assert.equal(agent.messages.at(-1)?.role, "assistant", "the partial reply stays in the history");
  });

  it("reports reasoning apart from the reply, and keeps it on the message", async () => {
    const provider = {
      name: "p",
      model: "m",
      complete: async (_s: string, _m: Message[], _t: unknown, onDelta?: (t: string, k: "text" | "reasoning") => void) => {
        onDelta?.("hmm", "reasoning");
        onDelta?.("Hi", "text");
        return { message: { role: "assistant" as const, content: "Hi", reasoning: "hmm" }, usage: { inputTokens: 0, outputTokens: 0 }, rawRequest: {} };
      },
    };
    const events: string[] = [];
    const agent = new Agent({ provider, tools: [], system: "", log: memoryLog().log, approve: allowAll });
    await agent.send("hi", {
      onReasoningDelta: (t) => events.push(`thinking:${t}`),
      onDelta: (t) => events.push(`delta:${t}`),
      onReasoning: (t) => events.push(`reasoning:${t}`),
      onText: (t) => events.push(`text:${t}`),
    });
    assert.deepEqual(events, ["thinking:hmm", "delta:Hi", "reasoning:hmm", "text:Hi"]);
    assert.equal(agent.messages.at(-1)?.reasoning, "hmm");
  });

  it("lastReasoning returns only the latest turn's reasoning, step by step", () => {
    const agent = new Agent({ provider: scriptedProvider([]).provider, tools: [], system: "", log: memoryLog().log, approve: allowAll });
    assert.deepEqual(agent.lastReasoning(), []);
    agent.messages = [
      { role: "user", content: "one" },
      { role: "assistant", content: "a", reasoning: "old turn" },
      { role: "user", content: "two" },
      { role: "assistant", content: "", reasoning: "step 1", toolCalls: [{ id: "x", name: "read", args: {} }] },
      { role: "tool", content: "r", toolCallId: "x" },
      { role: "assistant", content: "done", reasoning: "step 2" },
    ];
    assert.deepEqual(agent.lastReasoning(), ["step 1", "step 2"]);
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

  it("a denial ends the turn: the rest of the calls are skipped and the model is not asked again", async () => {
    const { agent, bash, read, seen } = setup([[{ name: "bash" }, { name: "read" }], [{ name: "bash" }], []], async () => "deny");
    await agent.send("go");
    assert.equal(seen.length, 1, "the model gets no chance to retry before the user replies");
    assert.equal(bash.calls.length + read.calls.length, 0);
    assert.deepEqual(toolResults(agent), [DENIED, SKIPPED], "every call still gets a result");
    assert.equal(agent.messages.at(-1)?.role, "tool");
  });

  it("'always' auto-approves that tool for the rest of the session", async () => {
    const asked: string[] = [];
    const answers: Decision[] = ["always", "deny"];
    const human: Approver = async (c) => (asked.push(c.name), answers.shift()!);
    const { agent, bash, write } = setup([[{ name: "bash" }, { name: "bash" }, { name: "write" }], [{ name: "bash" }], []], rememberAlways(human));
    await agent.send("go");
    await agent.send("next");
    assert.deepEqual(asked, ["bash", "write"], "bash is not asked again, not even in a later turn");
    assert.equal(bash.calls.length, 3);
    assert.equal(write.calls.length, 0);
  });
});

describe("Cancelling", () => {
  it("stops after the running step and skips the remaining calls", async () => {
    const controller = new AbortController();
    const { agent, read, seen } = setup([[{ name: "read" }, { name: "read" }], []]);
    const send = agent.send("go", { onToolResult: () => controller.abort() }, controller.signal);
    await assert.rejects(send, CancelledError);
    assert.equal(read.calls.length, 1);
    assert.equal(seen.length, 1);
    assert.match(toolResults(agent)[1], /cancelled/);
  });

  it("passes the signal to the running tool, so Esc can stop it", async () => {
    const controller = new AbortController();
    let got: AbortSignal | undefined;
    const slow = fakeTool("slow", false);
    slow.tool.run = async (_args, signal) => ((got = signal), controller.abort(), "stopped");
    const { provider } = scriptedProvider([[{ name: "slow" }], []]);
    const agent = new Agent({ provider, tools: [slow.tool], system: "", log: memoryLog().log, approve: allowAll });
    await assert.rejects(agent.send("go", {}, controller.signal), CancelledError);
    assert.equal(got, controller.signal);
    assert.deepEqual(toolResults(agent), ["stopped"]);
  });

  it("passes the signal to the provider", async () => {
    let got: AbortSignal | undefined;
    const provider = {
      name: "p",
      model: "m",
      complete: async (_s: string, _m: Message[], _t: unknown, _d: unknown, signal?: AbortSignal) => {
        got = signal;
        return { message: { role: "assistant" as const, content: "" }, usage: { inputTokens: 0, outputTokens: 0 }, rawRequest: {} };
      },
    };
    const agent = new Agent({ provider, tools: [], system: "", log: memoryLog().log, approve: allowAll });
    const controller = new AbortController();
    await agent.send("hi", {}, controller.signal);
    assert.equal(got, controller.signal);
  });
});
