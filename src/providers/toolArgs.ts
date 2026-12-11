import type { ToolCall } from "../types.js";

/** Why a call's arguments are incomplete when the reply hit the output token limit. */
export const CUT_OFF =
  "cut off: your reply hit the output token limit before the arguments were complete. " +
  "Send less per call: for a large file, write a first part, then add the rest with edit";

/**
 * Parses the JSON arguments a model sent for a tool call.
 * Models (especially small local ones) sometimes send broken JSON. Instead of
 * crashing the turn, we keep going with empty args and record why, so the
 * agent can tell the model and let it retry.
 * `cutOff`: the reply stopped at the output token limit, so the arguments may be incomplete.
 */
export function parseToolArgs(raw: string, cutOff = false): Pick<ToolCall, "args" | "invalidArgs"> {
  // The model hit the output limit mid-call: say so, or it just resends the same too-long call.
  if (cutOff) {
    try {
      const value = JSON.parse(raw);
      if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length) return { args: value };
    } catch {}
    return { args: {}, invalidArgs: CUT_OFF };
  }
  if (!raw.trim()) return { args: {} };
  const received = raw.length > 200 ? `${raw.slice(0, 200)}…` : raw;
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value)) return { args: value };
    return { args: {}, invalidArgs: `expected a JSON object, received: ${received}` };
  } catch (e: any) {
    return { args: {}, invalidArgs: `${e.message}. Received: ${received}` };
  }
}
