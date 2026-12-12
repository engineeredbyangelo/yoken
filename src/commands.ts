import type { Agent } from "./agent.js";

/** What a slash command is allowed to touch. Keeps commands decoupled from React. */
export interface CommandContext {
  agent: Agent;
  logPath: string;
  print(text: string): void;
  toggleContext(): void;
  showReasoning(): void;
  exit(): void;
}

export interface Command {
  name: string;
  description: string;
  run(ctx: CommandContext): void;
}

export const COMMANDS: Command[] = [
  {
    name: "help",
    description: "show commands and shortcuts",
    run: ({ print }) =>
      print(
        [
          "Commands",
          ...COMMANDS.map((c) => `  /${c.name.padEnd(9)} ${c.description}`),
          "",
          "Shortcuts",
          "  ctrl+o     toggle context panel",
          "  ctrl+t     read the model's full reasoning for the latest turn",
          "  esc        cancel the running turn",
          "  ctrl+c     quit",
          "  y / n / a  answer an approval prompt (allow / deny / always)",
        ].join("\n"),
      ),
  },
  {
    name: "context",
    description: "show what the model sees (also ctrl+o)",
    run: ({ toggleContext }) => toggleContext(),
  },
  {
    name: "reasoning",
    description: "read the model's full reasoning for the latest turn (also ctrl+t)",
    run: ({ showReasoning }) => showReasoning(),
  },
  {
    name: "cost",
    description: "show token usage for this session",
    run: ({ agent, print }) => {
      const t = agent.total;
      print(`Tokens: ${t.inputTokens.toLocaleString()} in · ${t.outputTokens.toLocaleString()} out`);
    },
  },
  {
    name: "clear",
    description: "start a fresh conversation",
    run: ({ agent, print }) => {
      agent.messages = [];
      print("Conversation cleared. The model starts with an empty context.");
    },
  },
  {
    name: "session",
    description: "show where this session is logged",
    run: ({ logPath, print }) => print(`Session log: ${logPath}\nReplay it with: yoken replay ${logPath}`),
  },
  { name: "exit", description: "quit Yoken", run: ({ exit }) => exit() },
];

/** Commands whose name starts with what the user has typed after "/". */
export function matchCommands(input: string): Command[] {
  if (!input.startsWith("/") || input.includes(" ")) return [];
  const q = input.slice(1).toLowerCase();
  return COMMANDS.filter((c) => c.name.startsWith(q));
}

export function findCommand(input: string): Command | undefined {
  return COMMANDS.find((c) => `/${c.name}` === input.trim().toLowerCase());
}
