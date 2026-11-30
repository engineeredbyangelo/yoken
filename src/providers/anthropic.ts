import type { Message, ModelResponse, Provider, ToolDef } from "../types.js";

/** Anthropic Messages API adapter. Uses plain fetch so nothing is hidden. */
export function anthropic(model: string, apiKey: string): Provider {
  return {
    name: "anthropic",
    model,
    async complete(system, messages, tools): Promise<ModelResponse> {
      const body = {
        model,
        max_tokens: 4096,
        system,
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        messages: toAnthropic(messages),
      };
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
      const data: any = await res.json();
      const text = data.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
      const toolCalls = data.content
        .filter((b: any) => b.type === "tool_use")
        .map((b: any) => ({ id: b.id, name: b.name, args: b.input }));
      return {
        message: { role: "assistant", content: text, toolCalls },
        usage: { inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens },
        rawRequest: body,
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
