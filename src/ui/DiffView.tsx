import { Box, Text } from "ink";
import type { DiffLine, FilePreview } from "../diff.js";
import { theme } from "./theme.js";

/** Most diff lines shown at once. Hiding part of a change defeats the point of showing it. */
export const DIFF_LINES = 40;
/** A brand-new file is all "+" lines; a shorter preview is enough. */
const NEW_FILE_LINES = 12;

/** A file change: "tool → path (summary)" and the diff below it. Used by the approval prompt and the transcript. */
export function DiffView({ tool, path, preview }: { tool: string; path: string; preview: FilePreview }) {
  const { summary, lines, isNew } = preview;
  const shown = lines.slice(0, isNew ? NEW_FILE_LINES : DIFF_LINES);
  return (
    <Box flexDirection="column">
      <Text dimColor>
        {tool} → {path} <Text color={isNew ? theme.user : theme.approval}>({summary})</Text>
      </Text>
      {shown.map((d, i) => <DiffRow key={i} d={d} />)}
      {lines.length > shown.length && <Text dimColor>… ({lines.length - shown.length} more lines)</Text>}
    </Box>
  );
}

function DiffRow({ d }: { d: DiffLine }) {
  if (d.kind === "gap") return <Text dimColor>  ⋯ {d.count} unchanged lines</Text>;
  const color = d.kind === "+" ? "green" : d.kind === "-" ? "red" : undefined;
  return <Text color={color} dimColor={d.kind === " "}>{`${d.kind} ${d.text}`}</Text>;
}
