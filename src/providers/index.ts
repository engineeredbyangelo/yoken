import type { Config } from "../config.js";
import type { Provider } from "../types.js";
import { anthropic } from "./anthropic.js";
import { demo } from "./demo.js";
import { openaiCompatible } from "./openai.js";

/** Builds the provider chosen in config. API keys come from the environment. */
export function createProvider({ provider, model }: Config): Provider {
  switch (provider) {
    case "anthropic":
      return anthropic(model ?? "claude-sonnet-4-5", need("ANTHROPIC_API_KEY"));
    case "openai":
      return openaiCompatible(model ?? "gpt-4o", need("OPENAI_API_KEY"), process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1");
    case "ollama":
      return openaiCompatible(model ?? "qwen2.5-coder", "ollama", process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1", "ollama");
    case "demo":
      return demo();
  }
}

function need(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`${key} is not set. Export it, or try: yoken --provider demo`);
  return v;
}
