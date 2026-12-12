import type { Message } from "./types.js";

const c = { dim: "\x1b[2m", cyan: "\x1b[36m", yellow: "\x1b[33m", green: "\x1b[32m", reset: "\x1b[0m" };
const ROLE_COLOR: Record<Message["role"], string> = { user: c.green, assistant: c.cyan, tool: c.dim };

/** Turns a session log (JSONL) into readable, colored lines: one per message, plus its tool calls. */
export function formatReplay(jsonl: string): string[] {
  const lines: string[] = [];
  for (const line of jsonl.split("\n").filter(Boolean)) {
    const { type, data } = JSON.parse(line) as { type: string; data: Message };
    if (type !== "message") continue;
    if (data.reasoning) lines.push(`${c.dim}[reasoning] ${data.reasoning}${c.reset}`);
    lines.push(`${ROLE_COLOR[data.role]}[${data.role}]${c.reset} ${data.content}`);
    for (const t of data.toolCalls ?? []) lines.push(`${c.yellow}  → ${t.name} ${JSON.stringify(t.args)}${c.reset}`);
  }
  return lines;
}
