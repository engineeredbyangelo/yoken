import type { ToolCall } from "../types.js";

/**
 * Parses the JSON arguments a model sent for a tool call.
 * Models (especially small local ones) sometimes send broken JSON. Instead of
 * crashing the turn, we keep going with empty args and record why, so the
 * agent can tell the model and let it retry.
 */
export function parseToolArgs(raw: string): Pick<ToolCall, "args" | "invalidArgs"> {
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
