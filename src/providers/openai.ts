import type { Message, ModelResponse, Provider } from "../types.js";

/**
 * OpenAI-compatible Chat Completions adapter.
 * Works with OpenAI, OpenRouter, Ollama (http://localhost:11434/v1), LM Studio, etc.
 */
export function openaiCompatible(model: string, apiKey: string, baseUrl: string, name = "openai"): Provider {
  return {
    name,
    model,
    async complete(system, messages, tools): Promise<ModelResponse> {
      const body = {
        model,
        messages: [{ role: "system", content: system }, ...messages.map(toOpenAI)],
        tools: tools.map((t) => ({
          type: "function",
          function: { name: t.name, description: t.description, parameters: t.parameters },
        })),
      };
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`${name} ${res.status}: ${await res.text()}`);
      const data: any = await res.json();
      const msg = data.choices[0].message;
      const toolCalls = (msg.tool_calls ?? []).map((c: any) => ({
        id: c.id,
        name: c.function.name,
        args: JSON.parse(c.function.arguments || "{}"),
      }));
      return {
        message: { role: "assistant", content: msg.content ?? "", toolCalls },
        usage: { inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 },
        rawRequest: body,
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
