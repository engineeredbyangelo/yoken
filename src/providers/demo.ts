import type { Message, ModelResponse, Provider } from "../types.js";
import { CancelledError } from "./stream.js";

/**
 * A scripted, offline "model" for trying Yoken without an API key.
 * It streams text and requests a tool so you can see every part of the UI.
 *
 *   YOKEN_PROVIDER=demo npm run dev
 */
export function demo(): Provider {
  return {
    name: "demo",
    model: "scripted",
    async complete(system, messages, tools, onDelta, signal): Promise<ModelResponse> {
      const last = messages[messages.length - 1];
      const afterTool = last?.role === "tool";

      const text = afterTool
        ? `Done! That's the full loop: I asked for a tool, you approved it, and I read the result.\n\nTry /context (or Ctrl+O) to see exactly what I was sent.`
        : `Hi! I'm the demo model: no API key, no network. I'll show you how an agent works.\n\nFirst I'll ask to run a shell command. Since bash can change your system, Yoken will ask you first.`;

      for (const word of text.split(/(?<= )/)) {
        await sleep(35);
        if (signal?.aborted) throw new CancelledError();
        onDelta?.(word);
      }

      const toolCalls = afterTool ? [] : [{ id: `demo_${messages.length}`, name: "bash", args: { command: "ls -la" } }];
      const message: Message = { role: "assistant", content: text, toolCalls };
      const input = Math.ceil((system.length + JSON.stringify(messages).length) / 4);
      return {
        message,
        usage: { inputTokens: input, outputTokens: Math.ceil(text.length / 4) },
        rawRequest: { model: "scripted", system, messages, tools: tools.map((t) => t.name) },
      };
    },
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
