import { Box, Text } from "ink";
import type { Agent } from "../agent.js";
import type { Message } from "../types.js";
import { theme } from "./theme.js";

const RECENT = 6;

/** The transparency panel: what the model will see on its next turn. */
export function ContextPanel({ agent }: { agent: Agent }) {
  const counts = countByRole(agent.messages);
  const recent = agent.messages.slice(-RECENT);

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.accent} paddingX={1} marginTop={1}>
      <Text color={theme.accent} bold>What the model sees</Text>
      <Row label="system" value={`${agent.system.length} chars`} />
      <Row label="tools" value={agent.tools.map((t) => (t.requiresApproval ? `${t.name}*` : t.name)).join("  ")} />
      <Row label="messages" value={`${agent.messages.length}  (${counts || "none yet"})`} />
      {recent.length > 0 && <Text color={theme.muted}>last {recent.length}:</Text>}
      {recent.map((m, i) => (
        <Text key={i} color={theme.muted} wrap="truncate-end">
          {"  "}{m.role.padEnd(9)} {preview(m)}
        </Text>
      ))}
      <Text color={theme.muted} dimColor>* asks before running  ·  every message and request is logged (/session)  ·  ctrl+o to close</Text>
    </Box>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Text>
      <Text color={theme.muted}>{label.padEnd(9)}</Text> {value}
    </Text>
  );
}

function countByRole(messages: Message[]): string {
  const counts: Record<string, number> = {};
  for (const m of messages) counts[m.role] = (counts[m.role] ?? 0) + 1;
  return Object.entries(counts).map(([r, n]) => `${n} ${r}`).join(", ");
}

function preview(m: Message): string {
  const text = m.content || m.toolCalls?.map((c) => `→ ${c.name}`).join(" ") || "";
  return text.replace(/\s+/g, " ");
}
