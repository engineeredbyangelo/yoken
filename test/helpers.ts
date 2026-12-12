import type { SessionLog } from "../src/session.js";
import type { Message, ModelResponse, Provider, ToolCall, ToolDef } from "../src/types.js";

/** A session log that records events in memory instead of writing files. */
export function memoryLog() {
  const events: { type: string; data: unknown }[] = [];
  const log = { path: "memory", write: (type: string, data: unknown) => events.push({ type, data }) };
  return { log: log as unknown as SessionLog, events };
}

/** A provider that replays scripted turns. Each turn is a list of tool calls (empty = final answer). */
export function scriptedProvider(turns: Array<Array<Pick<ToolCall, "name"> & Partial<ToolCall>>>, text = "") {
  let i = 0;
  const seen: Message[][] = [];
  const provider: Provider = {
    name: "scripted",
    model: "test",
    async complete(_system, messages, _tools, onDelta): Promise<ModelResponse> {
      seen.push([...messages]);
      const calls = (turns[i++] ?? []).map((c, n) => ({ id: `t${i}-${n}`, args: {}, ...c }));
      if (text) onDelta?.(text, "text");
      return {
        message: { role: "assistant", content: text, toolCalls: calls },
        usage: { inputTokens: 10, outputTokens: 5 },
        rawRequest: { turn: i },
      };
    },
  };
  return { provider, seen };
}

/** A tool that records whether it ran. */
export function fakeTool(name: string, requiresApproval: boolean, run?: ToolDef["run"]) {
  const calls: unknown[] = [];
  const tool: ToolDef = {
    name,
    description: name,
    parameters: { type: "object", properties: {} },
    requiresApproval,
    run: async (args) => (calls.push(args), run ? run(args) : `${name} ok`),
  };
  return { tool, calls };
}

/**
 * Replaces global fetch with one that streams the given SSE events,
 * split into tiny chunks to exercise buffering across boundaries.
 */
export function mockSSE(events: unknown[], { status = 200, chunk = 7 } = {}) {
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
  const requests: { url: string; body: any }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, body: JSON.parse(String(init.body)) });
    if (status !== 200) return new Response("boom", { status });
    const enc = new TextEncoder();
    return new Response(
      new ReadableStream({
        start(c) {
          for (let i = 0; i < body.length; i += chunk) c.enqueue(enc.encode(body.slice(i, i + chunk)));
          c.close();
        },
      }),
    );
  }) as typeof fetch;
  return { requests, restore: () => (globalThis.fetch = original) };
}
