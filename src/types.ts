/**
 * Core types. These are provider-neutral: every provider adapter translates
 * to/from these shapes. Reading this file tells you what an "agent" really is:
 * a list of messages plus a set of tools.
 */

export type Role = "user" | "assistant" | "tool";

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  /** Set when the model sent arguments that aren't valid JSON. The tool is not run. */
  invalidArgs?: string;
}

export interface Message {
  role: Role;
  content: string;
  toolCalls?: ToolCall[]; // assistant only
  /** What the model thought before answering (assistant only). Shown and logged, never sent back. */
  reasoning?: string;
  toolCallId?: string; // tool only
}

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema for the tool's arguments. */
  parameters: Record<string, unknown>;
  /** True if this tool can change your system (files, shell). The user is asked first. */
  requiresApproval: boolean;
  /** `signal` aborts when the user cancels (Esc); long-running tools should stop on it. */
  run(args: Record<string, unknown>, signal?: AbortSignal): Promise<string>;
}

/** How the user answered an approval prompt. */
export type Decision = "allow" | "deny" | "always";

/** Asks someone (a human, a policy, a test) whether a tool call may run. */
export type Approver = (call: ToolCall) => Promise<Decision>;

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface ModelResponse {
  message: Message;
  usage: Usage;
  /** Exact JSON sent to the API — surfaced for transparency. */
  rawRequest: unknown;
  /** The reply stopped at the output token limit (max_tokens) before the model finished. */
  cutOff?: boolean;
}

export interface Provider {
  name: string;
  model: string;
  /**
   * Streams text through onDelta as it arrives (`kind` tells the reply apart from the model's
   * reasoning), then resolves with the full response.
   * Rejects if the stream breaks or ends early, and with CancelledError when `signal` aborts.
   */
  complete(
    system: string,
    messages: Message[],
    tools: ToolDef[],
    onDelta?: (text: string, kind: "text" | "reasoning") => void,
    signal?: AbortSignal,
  ): Promise<ModelResponse>;
}
