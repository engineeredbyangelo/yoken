import { Box, Text } from "ink";
import type { Agent } from "../agent.js";
import { theme } from "./theme.js";

const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/** One quiet line: model on the left, what's in context and tokens on the right. */
export function StatusBar({ agent }: { agent: Agent }) {
  const t = agent.total;
  return (
    <Box justifyContent="space-between" paddingX={1}>
      <Text color={theme.muted}>
        {agent.provider.model}  ·  ctx {agent.messages.length} msgs  ·  {k(t.inputTokens)} in / {k(t.outputTokens)} out
      </Text>
      <Text color={theme.muted}>/help  ·  ctrl+o context</Text>
    </Box>
  );
}
