import { CancelledError } from "./providers/stream.js";
import type { Approver, Message, Provider, ToolCall, ToolDef, Usage } from "./types.js";
import type { SessionLog } from "./session.js";

export interface AgentOptions {
  provider: Provider;
  tools: ToolDef[];
  system: string;
  log: SessionLog;
  /** Consulted before any tool with requiresApproval runs. */
  approve: Approver;
}

export interface AgentEvents {
  /** Fires repeatedly while the model is writing. */
  onDelta?(text: string): void;
  /** Fires repeatedly while the model is thinking (reasoning models only). */
  onReasoningDelta?(text: string): void;
  /** Fires once with the complete reasoning of an assistant turn, before onText. */
  onReasoning?(text: string): void;
  /** Fires once with the complete text of an assistant turn. */
  onText?(text: string): void;
  onToolCall?(name: string, args: ToolCall["args"]): void;
  onToolResult?(name: string, result: string): void;
  onUsage?(turn: Usage, total: Usage): void;
}

const MAX_STEPS = 50;

export const DENIED = "The user denied this action. Your turn has ended; wait for the user's next message.";
export const CUT_OFF_REPLY =
  "The model hit its output token limit before finishing. Reasoning models can use it all on thinking. " +
  "Ask for less at once (e.g. \"write it in parts\"), or send \"continue\".";
export const SKIPPED = "Not run: the user denied an earlier action in this turn.";

/**
 * THE AGENT LOOP. This is the whole trick:
 *   1. send messages + tools to the model
 *   2. if it asks for tools, run them and append results
 *   3. repeat until it answers with no tool calls
 */
export class Agent {
  readonly provider: Provider;
  readonly tools: ToolDef[];
  readonly system: string;
  messages: Message[] = [];
  total: Usage = { inputTokens: 0, outputTokens: 0 };

  private readonly log: SessionLog;
  private readonly approve: Approver;

  constructor(opts: AgentOptions) {
    this.provider = opts.provider;
    this.tools = opts.tools;
    this.system = opts.system;
    this.log = opts.log;
    this.approve = opts.approve;
  }

  /**
   * Runs one user turn to completion. Ends early, without error, when the user denies
   * a tool call: the model must not carry on (or retry) until the user says what to do.
   * Aborting `signal` cancels it with a CancelledError.
   */
  /** The model's reasoning in the latest turn (since the last user message), one entry per step. */
  lastReasoning(): string[] {
    const steps: string[] = [];
    for (let i = this.messages.length - 1; i >= 0 && this.messages[i].role !== "user"; i--) {
      const r = this.messages[i].reasoning;
      if (r?.trim()) steps.unshift(r);
    }
    return steps;
  }

  async send(input: string, ev: AgentEvents = {}, signal?: AbortSignal): Promise<void> {
    this.push({ role: "user", content: input });

    for (let step = 0; step < MAX_STEPS; step++) {
      const onDelta = (t: string, kind: "text" | "reasoning") => (kind === "reasoning" ? ev.onReasoningDelta : ev.onDelta)?.(t);
      const res = await this.provider.complete(this.system, this.messages, this.tools, onDelta, signal);
      this.log.write("request", withoutMessages(res.rawRequest));

      this.total.inputTokens += res.usage.inputTokens;
      this.total.outputTokens += res.usage.outputTokens;
      ev.onUsage?.(res.usage, this.total);

      this.push(res.message);
      if (res.message.reasoning?.trim()) ev.onReasoning?.(res.message.reasoning);
      if (res.message.content.trim()) ev.onText?.(res.message.content);
      if (!res.message.toolCalls?.length) {
        // Never stop silently: a reply cut off at the output limit is not a final answer.
        if (res.cutOff) throw new Error(CUT_OFF_REPLY);
        return;
      }

      let denied = false;
      for (const call of res.message.toolCalls) {
        // Every call still gets a result: the API rejects a history with unanswered calls.
        if (denied || signal?.aborted) {
          this.push({ role: "tool", content: denied ? SKIPPED : "Not run: cancelled by the user.", toolCallId: call.id });
          continue;
        }
        ev.onToolCall?.(call.name, call.args);
        const { result, wasDenied } = await this.runTool(call, signal);
        denied = wasDenied;
        ev.onToolResult?.(call.name, result);
        this.push({ role: "tool", content: result, toolCallId: call.id });
      }
      if (denied) return;
      if (signal?.aborted) throw new CancelledError();
    }
    // Never stop silently: the UI shows this, and the user can say "continue".
    throw new Error(`Stopped after ${MAX_STEPS} steps without a final answer. Send a message to continue.`);
  }

  /** Looks up the tool, asks for approval if needed, runs it. Always returns a string for the model. */
  private async runTool(call: ToolCall, signal?: AbortSignal): Promise<{ result: string; wasDenied: boolean }> {
    const done = (result: string, wasDenied = false) => ({ result, wasDenied });
    const tool = this.tools.find((t) => t.name === call.name);
    if (!tool) return done(`Error: unknown tool ${call.name}`);
    if (call.invalidArgs) return done(`Error: invalid JSON arguments for ${call.name} (${call.invalidArgs}). Call the tool again with valid JSON.`);

    if (tool.requiresApproval) {
      const decision = await this.approve(call);
      this.log.write("approval", { tool: call.name, args: call.args, decision });
      // A denial is information, not a crash: the model reads it once the user replies.
      if (decision === "deny") return done(DENIED, true);
    }

    try {
      return done(await tool.run(call.args, signal));
    } catch (e: any) {
      return done(`Error: ${e.message}`);
    }
  }

  private push(m: Message) {
    this.messages.push(m);
    this.log.write("message", m);
  }
}

/**
 * Messages are logged once each as "message" events, so a request entry keeps
 * everything else (model, system, tools, settings) plus a count. Logging the
 * full history on every step would make the log grow quadratically.
 */
function withoutMessages(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { messages?: unknown }).messages)) return raw;
  const { messages, ...rest } = raw as { messages: unknown[] };
  return { ...rest, messageCount: messages.length };
}
