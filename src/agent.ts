import type { Message, Provider, ToolDef, Usage } from "./types.js";
import type { SessionLog } from "./session.js";

export interface AgentEvents {
  /** Fires repeatedly while the model is writing. */
  onDelta?(text: string): void;
  /** Fires once with the complete text of an assistant turn. */
  onText?(text: string): void;
  onToolCall?(name: string, args: unknown): void;
  onToolResult?(name: string, result: string): void;
  onUsage?(turn: Usage, total: Usage): void;
}

/**
 * THE AGENT LOOP. This is the whole trick:
 *   1. send messages + tools to the model
 *   2. if it asks for tools, run them and append results
 *   3. repeat until it answers with no tool calls
 */
export class Agent {
  messages: Message[] = [];
  total: Usage = { inputTokens: 0, outputTokens: 0 };
  lastRequest: unknown = null;

  constructor(
    public provider: Provider,
    public tools: ToolDef[],
    public system: string,
    private log: SessionLog,
  ) {}

  async send(input: string, ev: AgentEvents = {}): Promise<void> {
    this.push({ role: "user", content: input });

    for (let step = 0; step < 50; step++) {
      const res = await this.provider.complete(this.system, this.messages, this.tools, ev.onDelta);
      this.lastRequest = res.rawRequest;
      this.log.write("request", res.rawRequest);

      this.total.inputTokens += res.usage.inputTokens;
      this.total.outputTokens += res.usage.outputTokens;
      ev.onUsage?.(res.usage, this.total);

      this.push(res.message);
      if (res.message.content) ev.onText?.(res.message.content);
      if (!res.message.toolCalls?.length) return;

      for (const call of res.message.toolCalls) {
        ev.onToolCall?.(call.name, call.args);
        const tool = this.tools.find((t) => t.name === call.name);
        let result: string;
        try {
          result = tool ? await tool.run(call.args) : `Error: unknown tool ${call.name}`;
        } catch (e: any) {
          result = `Error: ${e.message}`;
        }
        ev.onToolResult?.(call.name, result);
        this.push({ role: "tool", content: result, toolCallId: call.id });
      }
    }
  }

  private push(m: Message) {
    this.messages.push(m);
    this.log.write("message", m);
  }
}
