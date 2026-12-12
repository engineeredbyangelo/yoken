import { Box, Text } from "ink";
import type { FilePreview } from "../diff.js";
import { DiffView } from "./DiffView.js";
import { glyph, theme } from "./theme.js";
import { Welcome, type WelcomeInfo } from "./Welcome.js";

/** One item in the conversation transcript. Printed once, never re-rendered. */
export type Entry =
  | { id: number; kind: "welcome"; info: WelcomeInfo }
  | { id: number; kind: "user" | "assistant" | "info" | "error"; text: string }
  | { id: number; kind: "tool"; name: string; summary: string }
  | { id: number; kind: "result"; text: string }
  /** `full`: the whole text (ctrl+t). Otherwise one collapsed line. */
  | { id: number; kind: "reasoning"; text: string; seconds?: number; full: boolean }
  | { id: number; kind: "change"; tool: string; path: string; preview: FilePreview };

const RESULT_LINES = 4;

export function EntryView({ e }: { e: Entry }) {
  switch (e.kind) {
    case "welcome":
      return <Welcome info={e.info} />;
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
    case "reasoning":
      return <Reasoning e={e} />;
    case "change":
      return (
        <Box paddingLeft={2}>
          <DiffView tool={e.tool} path={e.path} preview={e.preview} />
        </Box>
      );
    case "error":
      return <Text color={theme.error}>{glyph.error} {e.text}</Text>;
    case "info":
      return <Text color={theme.muted}>{e.text}</Text>;
  }
}

/** The model's reasoning: one collapsed line in the transcript, or the full text on request. */
function Reasoning({ e }: { e: Extract<Entry, { kind: "reasoning" }> }) {
  const words = e.text.trim().split(/\s+/).length;
  const took = e.seconds !== undefined ? ` for ${e.seconds}s` : "";
  if (!e.full)
    return (
      <Box marginTop={1}>
        <Text color={theme.muted}>
          {glyph.thinking} Thought{took} · {words.toLocaleString()} words · <Text bold>ctrl+t</Text> to read
        </Text>
      </Box>
    );
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color={theme.muted} bold>{glyph.thinking} Reasoning · {words.toLocaleString()} words</Text>
      <Box paddingLeft={2}>
        <Text color={theme.muted}>{e.text.trim()}</Text>
      </Box>
    </Box>
  );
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
