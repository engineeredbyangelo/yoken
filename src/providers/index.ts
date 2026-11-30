import type { Provider } from "../types.js";
import { anthropic } from "./anthropic.js";
import { demo } from "./demo.js";
import { openaiCompatible } from "./openai.js";

/** Pick a provider from env vars. YOKEN_PROVIDER = anthropic | openai | ollama | demo */
export function providerFromEnv(): Provider {
  const kind = process.env.YOKEN_PROVIDER ?? "anthropic";
  const model = process.env.YOKEN_MODEL;
  switch (kind) {
    case "anthropic":
      return anthropic(model ?? "claude-sonnet-4-5", need("ANTHROPIC_API_KEY"));
    case "openai":
      return openaiCompatible(
        model ?? "gpt-4o",
        need("OPENAI_API_KEY"),
        process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
      );
    case "ollama":
      return openaiCompatible(model ?? "qwen2.5-coder", "ollama", process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1", "ollama");
    case "demo":
      return demo();
    default:
      throw new Error(`Unknown YOKEN_PROVIDER: ${kind}`);
  }
}

function need(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing env var ${key}`);
  return v;
}
