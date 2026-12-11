import { Box, Text, useInput } from "ink";
import { previewChange } from "../diff.js";
import type { Decision, ToolCall } from "../types.js";
import { DiffView } from "./DiffView.js";
import { theme } from "./theme.js";

const KEYS: Record<string, Decision> = { y: "allow", n: "deny", a: "always" };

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
    case "edit":
      // Show what changes on disk as a diff, not just the arguments the model sent.
      return <DiffView tool={call.name} path={String(a.path)} preview={previewChange(call.name, a)!} />;
    default:
      return <Text dimColor>{JSON.stringify(call.args, null, 2)}</Text>;
  }
}
