import type { Message, ModelResponse, Provider, ToolCall } from "../types.js";
import { postStream } from "./stream.js";
import { parseToolArgs } from "./toolArgs.js";

/** Anthropic Messages API adapter. Uses plain fetch so nothing is hidden. */
export function anthropic(model: string, apiKey: string): Provider {
  return {
    name: "anthropic",
    model,
    async complete(system, messages, tools, onDelta, signal): Promise<ModelResponse> {
      const body = {
        model,
        max_tokens: 4096,
        stream: true,
        system,
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        messages: toAnthropic(messages),
      };
      const headers = { "x-api-key": apiKey, "anthropic-version": "2023-06-01" };
      const stream = postStream("https://api.anthropic.com/v1/messages", headers, body, { name: "Anthropic", signal });

      // Anthropic streams content blocks: text deltas and tool_use JSON fragments.
      let text = "";
      let finished = false;
      let cutOff = false;
      const blocks: Record<number, { id: string; name: string; json: string }> = {};
      const usage = { inputTokens: 0, outputTokens: 0 };
      for await (const ev of stream) {
        if (ev.type === "message_start") usage.inputTokens = ev.message.usage?.input_tokens ?? 0;
        else if (ev.type === "content_block_start" && ev.content_block.type === "tool_use")
          blocks[ev.index] = { id: ev.content_block.id, name: ev.content_block.name, json: "" };
        else if (ev.type === "content_block_delta") {
          if (ev.delta.type === "text_delta") {
            text += ev.delta.text;
            onDelta?.(ev.delta.text, "text");
          } else if (ev.delta.type === "input_json_delta") blocks[ev.index].json += ev.delta.partial_json;
        } else if (ev.type === "message_delta") {
          usage.outputTokens = ev.usage?.output_tokens ?? usage.outputTokens;
          if (ev.delta?.stop_reason === "max_tokens") cutOff = true;
        }
        else if (ev.type === "message_stop") finished = true;
        else if (ev.type === "error") throw new Error(`Anthropic stream error: ${JSON.stringify(ev.error)}`);
      }
      // No message_stop means the connection closed before the model was done.
      if (!finished) throw new Error("Anthropic: the response ended early, before the model finished. Try again.");
      const toolCalls: ToolCall[] = Object.values(blocks).map((b) => ({ id: b.id, name: b.name, ...parseToolArgs(b.json, cutOff) }));
      return {
        message: { role: "assistant", content: text, toolCalls },
        usage,
        rawRequest: body,
        cutOff,
      };
    },
  };
}

function toAnthropic(messages: Message[]) {
  const out: any[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: m.content });
    else if (m.role === "assistant") {
      const content: any[] = [];
      if (m.content) content.push({ type: "text", text: m.content });
      for (const c of m.toolCalls ?? []) content.push({ type: "tool_use", id: c.id, name: c.name, input: c.args });
      out.push({ role: "assistant", content });
    } else {
      const block = { type: "tool_result", tool_use_id: m.toolCallId, content: m.content };
      const last = out[out.length - 1];
      // Consecutive tool results are merged into one user turn.
      if (last?.role === "user" && Array.isArray(last.content)) last.content.push(block);
      else out.push({ role: "user", content: [block] });
    }
  }
  return out;
}
