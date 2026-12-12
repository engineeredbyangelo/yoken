import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { anthropic } from "../src/providers/anthropic.js";
import { openaiCompatible } from "../src/providers/openai.js";
import { CUT_OFF } from "../src/providers/toolArgs.js";
import type { Message } from "../src/types.js";
import { mockSSE } from "./helpers.js";

const user: Message[] = [{ role: "user", content: "hi" }];
let restore = () => {};
afterEach(() => restore());

describe("Anthropic provider", () => {
  it("streams text, assembles tool calls and reads usage", async () => {
    const m = mockSSE([
      { type: "message_start", message: { usage: { input_tokens: 42 } } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello " } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "world" } },
      { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "tu_1", name: "read" } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"pa' } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: 'th":"a.txt"}' } },
      { type: "message_delta", usage: { output_tokens: 9 } },
      { type: "message_stop" },
    ]);
    restore = m.restore;
    const deltas: string[] = [];
    const res = await anthropic("m", "k").complete("sys", user, [], (d) => deltas.push(d));

    assert.deepEqual(deltas, ["Hello ", "world"]);
    assert.equal(res.message.content, "Hello world");
    assert.deepEqual(res.message.toolCalls, [{ id: "tu_1", name: "read", args: { path: "a.txt" } }]);
    assert.deepEqual(res.usage, { inputTokens: 42, outputTokens: 9 });
    assert.equal(m.requests[0].body.stream, true);
  });

  it("merges consecutive tool results into one user turn", async () => {
    const m = mockSSE([{ type: "message_stop" }]);
    restore = m.restore;
    await anthropic("m", "k").complete("sys", [
      { role: "user", content: "go" },
      { role: "assistant", content: "", toolCalls: [{ id: "a", name: "read", args: {} }, { id: "b", name: "read", args: {} }] },
      { role: "tool", content: "1", toolCallId: "a" },
      { role: "tool", content: "2", toolCallId: "b" },
    ], []);
    const sent = m.requests[0].body.messages;
    assert.equal(sent.length, 3);
    assert.equal(sent[2].content.length, 2);
  });

  it("says when tool arguments were cut off by the output limit", async () => {
    restore = mockSSE([
      { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "tu_1", name: "write" } },
      { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"path":"a.txt","content":"lo' } },
      { type: "message_delta", delta: { stop_reason: "max_tokens" }, usage: { output_tokens: 4096 } },
      { type: "message_stop" },
    ]).restore;
    const res = await anthropic("m", "k").complete("s", user, []);
    assert.deepEqual(res.message.toolCalls, [{ id: "tu_1", name: "write", args: {}, invalidArgs: CUT_OFF }]);
    assert.equal(res.cutOff, true);
  });

  it("rejects a stream that ends before message_stop", async () => {
    restore = mockSSE([{ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "cut" } }]).restore;
    await assert.rejects(anthropic("m", "k").complete("s", user, []), /ended early/);
  });

  it("throws on HTTP errors", async () => {
    restore = mockSSE([], { status: 401 }).restore;
    await assert.rejects(anthropic("m", "k").complete("s", user, []), /Anthropic 401/);
  });
});

describe("OpenAI-compatible provider", () => {
  it("streams text, assembles tool calls and reads usage", async () => {
    const m = mockSSE([
      { choices: [{ delta: { content: "Hi " } }] },
      { choices: [{ delta: { content: "there" } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "bash", arguments: '{"comm' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'and":"ls"}' } }] } }] },
      { choices: [{ delta: {}, finish_reason: "tool_calls" }] },
      { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } },
    ]);
    restore = m.restore;
    const deltas: string[] = [];
    const res = await openaiCompatible("m", "k", "http://x/v1/").complete("sys", user, [], (d) => deltas.push(d));

    assert.deepEqual(deltas, ["Hi ", "there"]);
    assert.deepEqual(res.message.toolCalls, [{ id: "c1", name: "bash", args: { command: "ls" } }]);
    assert.deepEqual(res.usage, { inputTokens: 10, outputTokens: 5 });
    assert.equal(m.requests[0].url, "http://x/v1/chat/completions");
    assert.equal(m.requests[0].body.messages[0].role, "system");
  });

  it("streams reasoning apart from the reply, in every format servers use", async () => {
    restore = mockSSE([
      { choices: [{ delta: { reasoning: "Open" } }] },
      { choices: [{ delta: { reasoning_content: "Router, " } }] },
      { choices: [{ delta: { reasoning_details: [{ type: "reasoning.text", text: "then " }, { type: "reasoning.summary", summary: "details." }] } }] },
      { choices: [{ delta: { reasoning_details: [{ type: "reasoning.encrypted", data: "xyz" }] } }] },
      { choices: [{ delta: { content: "Answer" } }] },
      { choices: [{ delta: {}, finish_reason: "stop" }] },
    ]).restore;
    const got: string[] = [];
    const res = await openaiCompatible("m", "k", "http://x").complete("s", user, [], (d, kind) => got.push(`${kind}:${d}`));
    assert.deepEqual(got, ["reasoning:Open", "reasoning:Router, ", "reasoning:then details.", "text:Answer"]);
    assert.equal(res.message.reasoning, "OpenRouter, then details.");
    assert.equal(res.message.content, "Answer");
  });

  it("never sends reasoning back to the model", async () => {
    const m = mockSSE([{ choices: [{ delta: {}, finish_reason: "stop" }] }]);
    restore = m.restore;
    const history: Message[] = [
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello", reasoning: "SECRET THOUGHTS" },
      { role: "user", content: "again" },
    ];
    await openaiCompatible("m", "k", "http://x").complete("s", history, []);
    assert.doesNotMatch(JSON.stringify(m.requests[0].body), /SECRET THOUGHTS/);
  });

  it("leaves reasoning out of the message when there was none", async () => {
    restore = mockSSE([{ choices: [{ delta: { content: "hi" }, finish_reason: "stop" }] }]).restore;
    const res = await openaiCompatible("m", "k", "http://x").complete("s", user, []);
    assert.equal("reasoning" in res.message, false);
  });

  it("caps max_tokens only when asked (OpenRouter reserves credit for it)", async () => {
    const done = [{ choices: [{ delta: {}, finish_reason: "stop" }] }];
    let m = mockSSE(done);
    restore = m.restore;
    await openaiCompatible("m", "k", "http://x").complete("s", user, []);
    assert.equal("max_tokens" in m.requests[0].body, false);
    m.restore();

    m = mockSSE(done);
    restore = m.restore;
    await openaiCompatible("m", "k", "http://x", "openrouter", 4096).complete("s", user, []);
    assert.equal(m.requests[0].body.max_tokens, 4096);
  });

  it("keeps going when the model sends broken tool-call JSON", async () => {
    restore = mockSSE([
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "bash", arguments: '{"command": "ls' } }] } }] },
      { choices: [{ delta: {}, finish_reason: "tool_calls" }] },
    ]).restore;
    const res = await openaiCompatible("m", "k", "http://x").complete("s", user, []);
    const [call] = res.message.toolCalls!;
    assert.deepEqual(call.args, {});
    assert.match(call.invalidArgs!, /Received: \{"command": "ls/);
  });

  it("says when tool arguments were cut off by the output limit, keeping complete calls", async () => {
    restore = mockSSE([
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "read", arguments: '{"path":"a"}' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 1, id: "c2", function: { name: "write", arguments: '{"path":"b","content":"lo' } }] } }] },
      { choices: [{ delta: {}, finish_reason: "length" }] },
    ]).restore;
    const res = await openaiCompatible("m", "k", "http://x").complete("s", user, []);
    assert.deepEqual(res.message.toolCalls, [
      { id: "c1", name: "read", args: { path: "a" } },
      { id: "c2", name: "write", args: {}, invalidArgs: CUT_OFF },
    ]);
    assert.equal(res.cutOff, true);
  });

  it("rejects a stream that ends without a finish_reason", async () => {
    restore = mockSSE([{ choices: [{ delta: { content: "This answer is cut" } }] }]).restore;
    await assert.rejects(openaiCompatible("m", "k", "http://x").complete("s", user, []), /openai: the response ended early/);
  });

  it("rejects an error sent inside the stream", async () => {
    restore = mockSSE([
      { choices: [{ delta: { content: "Starting... " } }] },
      { error: { message: "Provider returned error", code: 502 } },
    ]).restore;
    await assert.rejects(openaiCompatible("m", "k", "http://x").complete("s", user, []), /stream error: Provider returned error/);
  });

  it("throws on HTTP errors", async () => {
    restore = mockSSE([], { status: 500 }).restore;
    await assert.rejects(openaiCompatible("m", "k", "http://x").complete("s", user, []), /openai 500/);
  });
});
