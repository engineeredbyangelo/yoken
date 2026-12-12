/** One place for colors and glyphs, so the whole UI stays consistent. */
export const theme = {
  accent: "cyan",
  user: "green",
  tool: "yellow",
  approval: "magenta",
  error: "red",
  muted: "gray",
} as const;

export const glyph = {
  prompt: "›",
  user: "›",
  assistant: "◆",
  tool: "●",
  result: "⎿",
  info: "·",
  thinking: "✻",
  error: "✖",
} as const;
