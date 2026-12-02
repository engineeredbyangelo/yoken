import { Box, Text, useInput } from "ink";
import type { Decision, ToolCall } from "../types.js";
import { theme } from "./theme.js";

const KEYS: Record<string, Decision> = { y: "allow", n: "deny", a: "always" };
const PREVIEW_LINES = 12;

/** Shows exactly what a tool is about to do and waits for y / n / a. */
export function ApprovalPrompt({ call, onDecide }: { call: ToolCall; onDecide: (d: Decision) => void }) {
  useInput((ch, key) => {
    if (key.escape) return onDecide("deny");
    const decision = KEYS[ch.toLowerCase()];
    if (decision) onDecide(decision);
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.approval} paddingX={1} marginTop={1}>
      <Text color={theme.approval} bold>
        Allow <Text color={theme.tool}>{call.name}</Text>?
      </Text>
      <Preview call={call} />
      <Box marginTop={1}>
        <Text>
          <Text color={theme.user} bold>y</Text> allow   <Text color={theme.error} bold>n</Text> deny   <Text color={theme.accent} bold>a</Text> always allow {call.name}   <Text color={theme.muted}>esc deny</Text>
        </Text>
      </Box>
    </Box>
  );
}

/** Tool-specific previews. Unknown tools fall back to raw JSON args. */
function Preview({ call }: { call: ToolCall }) {
  const a = call.args as Record<string, string>;
  switch (call.name) {
    case "bash":
      return <Text color="white">$ {a.command}</Text>;
    case "write":
      return (
        <Box flexDirection="column">
          <Text dimColor>write → {a.path}</Text>
          <Text>{clip(a.content)}</Text>
        </Box>
      );
    case "edit":
      return (
        <Box flexDirection="column">
          <Text dimColor>edit → {a.path}</Text>
          <Text color="red">{prefix(clip(a.oldText), "- ")}</Text>
          <Text color="green">{prefix(clip(a.newText), "+ ")}</Text>
        </Box>
      );
    default:
      return <Text dimColor>{JSON.stringify(call.args, null, 2)}</Text>;
  }
}

function clip(s = ""): string {
  const lines = s.split("\n");
  if (lines.length <= PREVIEW_LINES) return s;
  return [...lines.slice(0, PREVIEW_LINES), `… (${lines.length - PREVIEW_LINES} more lines)`].join("\n");
}

const prefix = (s: string, p: string) => s.split("\n").map((l) => p + l).join("\n");
