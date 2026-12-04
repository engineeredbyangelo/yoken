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
  /** Fires once with the complete text of an assistant turn. */
  onText?(text: string): void;
  onToolCall?(name: string, args: ToolCall["args"]): void;
  onToolResult?(name: string, result: string): void;
  onUsage?(turn: Usage, total: Usage): void;
}

const MAX_STEPS = 50;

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

  async send(input: string, ev: AgentEvents = {}): Promise<void> {
    this.push({ role: "user", content: input });

    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await this.provider.complete(this.system, this.messages, this.tools, ev.onDelta);
      this.log.write("request", withoutMessages(res.rawRequest));

      this.total.inputTokens += res.usage.inputTokens;
      this.total.outputTokens += res.usage.outputTokens;
      ev.onUsage?.(res.usage, this.total);

      this.push(res.message);
      if (res.message.content) ev.onText?.(res.message.content);
      if (!res.message.toolCalls?.length) return;

      for (const call of res.message.toolCalls) {
        ev.onToolCall?.(call.name, call.args);
        const result = await this.runTool(call);
        ev.onToolResult?.(call.name, result);
        this.push({ role: "tool", content: result, toolCallId: call.id });
      }
    }
    // Never stop silently: the UI shows this, and the user can say "continue".
    throw new Error(`Stopped after ${MAX_STEPS} steps without a final answer. Send a message to continue.`);
  }

  /** Looks up the tool, asks for approval if needed, runs it. Always returns a string for the model. */
  private async runTool(call: ToolCall): Promise<string> {
    const tool = this.tools.find((t) => t.name === call.name);
    if (!tool) return `Error: unknown tool ${call.name}`;
    if (call.invalidArgs) return `Error: invalid JSON arguments for ${call.name} (${call.invalidArgs}). Call the tool again with valid JSON.`;

    if (tool.requiresApproval) {
      const decision = await this.approve(call);
      this.log.write("approval", { tool: call.name, args: call.args, decision });
      // A denial is information, not a crash: the model reads it and can change course.
      if (decision === "deny") return "The user denied this action. Ask them how to proceed or try a different approach.";
    }

    try {
      return await tool.run(call.args);
    } catch (e: any) {
      return `Error: ${e.message}`;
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
