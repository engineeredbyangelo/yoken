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

      // Thinks out loud first, like a reasoning model, so every part of the UI shows up.
      const reasoning = afterTool
        ? "The command ran and I can see the files. Time to wrap up and point to /context."
        : "The user wants to see how an agent works. Showing beats telling: I'll run a harmless, read-only command so they can watch the approval step.";
      const stream = async (s: string, kind: "text" | "reasoning") => {
        for (const word of s.split(/(?<= )/)) {
          await sleep(35);
          if (signal?.aborted) throw new CancelledError();
          onDelta?.(word, kind);
        }
      };
      await stream(reasoning, "reasoning");
      await stream(text, "text");

      const toolCalls = afterTool ? [] : [{ id: `demo_${messages.length}`, name: "bash", args: { command: "ls -la" } }];
      const message: Message = { role: "assistant", content: text, toolCalls, reasoning };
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
