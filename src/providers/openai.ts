import type { Message, ModelResponse, Provider, ToolCall } from "../types.js";
import { postStream } from "./stream.js";
import { parseToolArgs } from "./toolArgs.js";

/**
 * OpenAI-compatible Chat Completions adapter.
 * Works with OpenAI, OpenRouter, Ollama (http://localhost:11434/v1), LM Studio, etc.
 */
export function openaiCompatible(
  model: string,
  apiKey: string,
  baseUrl: string,
  name = "openai",
  /**
   * Cap on reply length. Unset, OpenRouter reserves credit for the model's full output
   * limit (e.g. 64k tokens) and refuses the request on a small balance. Left unset for
   * OpenAI itself, whose newer models reject max_tokens.
   */
  maxTokens?: number,
): Provider {
  return {
    name,
    model,
    async complete(system, messages, tools, onDelta, signal): Promise<ModelResponse> {
      const body = {
        model,
        ...(maxTokens ? { max_tokens: maxTokens } : {}),
        stream: true,
        stream_options: { include_usage: true },
        messages: [{ role: "system", content: system }, ...messages.map(toOpenAI)],
        tools: tools.map((t) => ({
          type: "function",
          function: { name: t.name, description: t.description, parameters: t.parameters },
        })),
      };
      const url = `${baseUrl.replace(/\/$/, "")}/chat/completions`;
      const stream = postStream(url, { authorization: `Bearer ${apiKey}` }, body, { name, signal });

      // Chunks carry text deltas and tool-call fragments keyed by index.
      let text = "";
      let finished = false;
      let cutOff = false;
      const calls: Record<number, { id: string; name: string; args: string }> = {};
      const usage = { inputTokens: 0, outputTokens: 0 };
      for await (const chunk of stream) {
        // Some servers (e.g. OpenRouter) report failures inside an otherwise OK stream.
        if (chunk.error) throw new Error(`${name} stream error: ${chunk.error.message ?? JSON.stringify(chunk.error)}`);
        const reason = chunk.choices?.[0]?.finish_reason;
        if (reason) finished = true;
        if (reason === "length") cutOff = true;
        if (chunk.usage) {
          usage.inputTokens = chunk.usage.prompt_tokens ?? 0;
          usage.outputTokens = chunk.usage.completion_tokens ?? 0;
        }
        const delta = chunk.choices?.[0]?.delta;
        if (!delta) continue;
        if (delta.content) {
          text += delta.content;
          onDelta?.(delta.content);
        }
        for (const tc of delta.tool_calls ?? []) {
          const c = (calls[tc.index ?? 0] ??= { id: "", name: "", args: "" });
          if (tc.id) c.id = tc.id;
          if (tc.function?.name) c.name += tc.function.name;
          if (tc.function?.arguments) c.args += tc.function.arguments;
        }
      }
      // No finish_reason means the connection closed before the model was done.
      if (!finished) throw new Error(`${name}: the response ended early, before the model finished. Try again.`);
      const toolCalls: ToolCall[] = Object.values(calls).map((c, i) => ({
        id: c.id || `call_${i}`,
        name: c.name,
        ...parseToolArgs(c.args, cutOff),
      }));
      return {
        message: { role: "assistant", content: text, toolCalls },
        usage,
        rawRequest: body,
        cutOff,
      };
    },
  };
}

function toOpenAI(m: Message) {
  if (m.role === "tool") return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
  if (m.role === "assistant" && m.toolCalls?.length)
    return {
      role: "assistant",
      content: m.content || null,
      tool_calls: m.toolCalls.map((c) => ({
        id: c.id,
        type: "function",
        function: { name: c.name, arguments: JSON.stringify(c.args) },
      })),
    };
  return { role: m.role, content: m.content };
}
