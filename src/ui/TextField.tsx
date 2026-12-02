import { Text, useInput } from "ink";
import { useState } from "react";
import { theme } from "./theme.js";

interface Props {
  value: string;
  onChange(value: string): void;
  onSubmit(value: string): void;
  placeholder?: string;
  /** Called for Tab; return a new value to replace the input (e.g. a completion). */
  onTab?(): string | undefined;
}

/**
 * A minimal single-line text input. Ctrl/Meta key combos are ignored so they
 * can be used as app shortcuts (ctrl+o, etc.) without typing a letter.
 */
export function TextField({ value, onChange, onSubmit, placeholder = "", onTab }: Props) {
  const [cursor, setCursor] = useState(value.length);
  const pos = Math.min(cursor, value.length);

  const set = (next: string, nextCursor: number) => {
    onChange(next);
    setCursor(nextCursor);
  };

  useInput((input, key) => {
    if (key.return) return onSubmit(value);
    if (key.tab) {
      const next = onTab?.();
      if (next !== undefined) set(next, next.length);
      return;
    }
    if (key.leftArrow) return setCursor(Math.max(0, pos - 1));
    if (key.rightArrow) return setCursor(Math.min(value.length, pos + 1));
    if (key.ctrl && input === "a") return setCursor(0);
    if (key.ctrl && input === "e") return setCursor(value.length);
    if (key.ctrl && input === "u") return set("", 0);
    if (key.backspace || key.delete) {
      if (pos === 0) return;
      return set(value.slice(0, pos - 1) + value.slice(pos), pos - 1);
    }
    if (key.ctrl || key.meta || key.escape || key.upArrow || key.downArrow) return;
    if (input) set(value.slice(0, pos) + input + value.slice(pos), pos + input.length);
  });

  if (!value) {
    return (
      <Text>
        <Text inverse>{placeholder[0] ?? " "}</Text>
        <Text color={theme.muted}>{placeholder.slice(1)}</Text>
      </Text>
    );
  }
  return (
    <Text>
      {value.slice(0, pos)}
      <Text inverse>{value[pos] ?? " "}</Text>
      {value.slice(pos + 1)}
    </Text>
  );
}
