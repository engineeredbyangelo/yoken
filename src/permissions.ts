import type { Approver } from "./types.js";

/**
 * Approval policies. Each one is just an Approver, so they compose:
 *
 *   rememberAlways(askTheHuman)   ← normal mode
 *   allowAll                      ← --yolo mode
 */

/** Approves everything without asking. */
export const allowAll: Approver = async () => "allow";

/**
 * Wraps an approver so that answering "always" for a tool
 * auto-approves that tool for the rest of the session.
 */
export function rememberAlways(ask: Approver): Approver {
  const trusted = new Set<string>();
  return async (call) => {
    if (trusted.has(call.name)) return "allow";
    const decision = await ask(call);
    if (decision === "always") trusted.add(call.name);
    return decision;
  };
}
