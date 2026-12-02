import { Box, Text } from "ink";
import { glyph, theme } from "./theme.js";

/** One item in the conversation transcript. Printed once, never re-rendered. */
export type Entry =
  | { id: number; kind: "banner"; provider: string; model: string; hint?: string; yolo: boolean }
  | { id: number; kind: "user" | "assistant" | "info" | "error"; text: string }
  | { id: number; kind: "tool"; name: string; summary: string }
  | { id: number; kind: "result"; text: string };

const RESULT_LINES = 4;

export function EntryView({ e }: { e: Entry }) {
  switch (e.kind) {
    case "banner":
      return (
        <Box flexDirection="column" marginBottom={1}>
          <Text>
            <Text color={theme.accent} bold>yoken</Text>
            <Text color={theme.muted}>  {e.provider}/{e.model}  ·  /help for commands</Text>
          </Text>
          {e.hint && <Text color={theme.muted}>{e.hint}</Text>}
          {e.yolo && <Text color={theme.error}>--yolo: tools run without asking</Text>}
        </Box>
      );
    case "user":
      return (
        <Box marginTop={1}>
          <Text color={theme.user} bold>{glyph.user} {e.text}</Text>
        </Box>
      );
    case "assistant":
      return (
        <Box marginTop={1}>
          <Text color={theme.accent}>{glyph.assistant} </Text>
          <Text>{e.text}</Text>
        </Box>
      );
    case "tool":
      return (
        <Box marginTop={1}>
          <Text color={theme.tool}>{glyph.tool} <Text bold>{e.name}</Text></Text>
          <Text color={theme.muted}>  {e.summary}</Text>
        </Box>
      );
    case "result":
      return <ToolResult text={e.text} />;
    case "error":
      return <Text color={theme.error}>{glyph.error} {e.text}</Text>;
    case "info":
      return <Text color={theme.muted}>{e.text}</Text>;
  }
}

/** Collapses long tool output so the transcript stays readable. */
function ToolResult({ text }: { text: string }) {
  const lines = text.trimEnd().split("\n");
  const shown = lines.slice(0, RESULT_LINES);
  const hidden = lines.length - shown.length;
  return (
    <Box flexDirection="column" paddingLeft={2}>
      {shown.map((l, i) => (
        <Text key={i} color={theme.muted} wrap="truncate-end">
          {i === 0 ? `${glyph.result} ` : "  "}{l}
        </Text>
      ))}
      {hidden > 0 && <Text color={theme.muted} dimColor>  … +{hidden} more lines</Text>}
    </Box>
  );
}

/** A short, human summary of a tool call's arguments. */
export function summarizeArgs(name: string, args: Record<string, unknown>): string {
  const s = (k: string) => String(args[k] ?? "");
  switch (name) {
    case "bash": return s("command");
    case "read":
    case "write":
    case "edit": return s("path");
    default: return JSON.stringify(args).slice(0, 120);
  }
}
