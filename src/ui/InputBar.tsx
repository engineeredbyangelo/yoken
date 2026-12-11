import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import { useState } from "react";
import { matchCommands } from "../commands.js";
import { TextField } from "./TextField.js";
import { glyph, theme } from "./theme.js";

interface Props {
  busy: boolean;
  streaming: boolean;
  onSubmit(text: string): void;
}

/** Prompt box with slash-command hints. Tab completes a command. */
export function InputBar({ busy, streaming, onSubmit }: Props) {
  const [value, setValue] = useState("");
  const hints = matchCommands(value);

  function submit(text: string) {
    // "/he" + Enter runs /help when it is the only match.
    const completed = hints.length === 1 ? `/${hints[0].name}` : text;
    setValue("");
    onSubmit(completed);
  }

  return (
    <Box flexDirection="column" marginTop={1}>
      <Box borderStyle="round" borderColor={busy ? theme.tool : theme.muted} paddingX={1}>
        {busy ? (
          <Text color={theme.tool}>
            <Spinner type="dots" /> {streaming ? "writing" : "thinking"}… <Text color={theme.muted}>esc to cancel</Text>
          </Text>
        ) : (
          <>
            <Text color={theme.user}>{glyph.prompt} </Text>
            <TextField
              value={value}
              onChange={setValue}
              onSubmit={submit}
              onTab={() => (hints[0] ? `/${hints[0].name}` : undefined)}
              placeholder="What should we build?  (/ for commands)"
            />
          </>
        )}
      </Box>
      {!busy && hints.length > 0 && (
        <Box flexDirection="column" paddingX={2}>
          {hints.map((c, i) => (
            <Text key={c.name}>
              <Text color={i === 0 ? theme.accent : undefined}>/{c.name.padEnd(9)}</Text>
              <Text color={theme.muted}>{c.description}</Text>
            </Text>
          ))}
        </Box>
      )}
    </Box>
  );
}
