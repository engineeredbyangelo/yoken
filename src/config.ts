/**
 * Resolves Yoken's settings from CLI flags, then env vars, then smart defaults.
 * Pure function of (argv, env) so it is easy to test.
 */

export const PROVIDERS = ["anthropic", "openai", "openrouter", "ollama", "demo"] as const;
export type ProviderName = (typeof PROVIDERS)[number];

export interface Config {
  provider: ProviderName;
  model?: string;
  yolo: boolean;
  /** Set when we fell back to demo because no API key was found. */
  fellBackToDemo: boolean;
}

export type ParsedArgs =
  | { kind: "run"; config: Config }
  | { kind: "replay"; file: string }
  | { kind: "help" }
  | { kind: "version" }
  | { kind: "error"; message: string };

export const HELP = `yoken: a transparent coding agent for your terminal

Usage
  yoken [options]                 start an interactive session
  yoken replay <session.jsonl>    replay a saved session

Options
  -p, --provider <name>   ${PROVIDERS.join(" | ")}
  -m, --model <id>        model id (e.g. claude-sonnet-4-5, gpt-4o, anthropic/claude-sonnet-4.5, qwen2.5-coder)
      --yolo              run tools without asking for approval
  -h, --help              show this help
  -v, --version           show version

Environment
  ANTHROPIC_API_KEY, OPENAI_API_KEY, OPENAI_BASE_URL, OPENROUTER_API_KEY, OLLAMA_BASE_URL
  YOKEN_PROVIDER, YOKEN_MODEL   (same as --provider / --model)

With no provider set, Yoken picks Anthropic, OpenAI or OpenRouter (in that order)
if a key is present,
otherwise starts the offline demo.`;

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv): ParsedArgs {
  const positional: string[] = [];
  let provider = env.YOKEN_PROVIDER;
  let model = env.YOKEN_MODEL;
  let yolo = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") return { kind: "help" };
    if (a === "-v" || a === "--version") return { kind: "version" };
    if (a === "--yolo") yolo = true;
    else if (a === "-p" || a === "--provider" || a === "-m" || a === "--model") {
      const value = argv[++i];
      if (!value || value.startsWith("-")) return { kind: "error", message: `${a} needs a value. Try yoken --help` };
      if (a === "-p" || a === "--provider") provider = value;
      else model = value;
    } else if (a.startsWith("-")) return { kind: "error", message: `Unknown option ${a}. Try yoken --help` };
    else positional.push(a);
  }

  if (positional[0] === "replay") {
    return positional[1]
      ? { kind: "replay", file: positional[1] }
      : { kind: "error", message: "Usage: yoken replay <session.jsonl>" };
  }
  if (positional.length) return { kind: "error", message: `Unknown command ${positional[0]}. Try yoken --help` };

  if (provider && !PROVIDERS.includes(provider as ProviderName)) {
    return { kind: "error", message: `Unknown provider "${provider}". Choose one of: ${PROVIDERS.join(", ")}` };
  }

  const detected: ProviderName | undefined = env.ANTHROPIC_API_KEY
    ? "anthropic"
    : env.OPENAI_API_KEY
      ? "openai"
      : env.OPENROUTER_API_KEY
        ? "openrouter"
        : undefined;
  const resolved = (provider as ProviderName | undefined) ?? detected ?? "demo";
  return { kind: "run", config: { provider: resolved, model, yolo, fellBackToDemo: !provider && !detected } };
}
