import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { anthropic } from "../src/providers/anthropic.js";
import { openaiCompatible } from "../src/providers/openai.js";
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
    const m = mockSSE([]);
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

  it("keeps going when the model sends broken tool-call JSON", async () => {
    restore = mockSSE([
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "bash", arguments: '{"command": "ls' } }] } }] },
    ]).restore;
    const res = await openaiCompatible("m", "k", "http://x").complete("s", user, []);
    const [call] = res.message.toolCalls!;
    assert.deepEqual(call.args, {});
    assert.match(call.invalidArgs!, /Received: \{"command": "ls/);
  });

  it("throws on HTTP errors", async () => {
    restore = mockSSE([], { status: 500 }).restore;
    await assert.rejects(openaiCompatible("m", "k", "http://x").complete("s", user, []), /openai 500/);
  });
});
