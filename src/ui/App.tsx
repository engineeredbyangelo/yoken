import { Box, Static, Text, useApp, useInput } from "ink";
import Spinner from "ink-spinner";
import TextInput from "ink-text-input";
import { useState } from "react";
import type { Agent } from "../agent.js";
import type { Approver, Decision, ToolCall, Usage } from "../types.js";
import { ApprovalPrompt } from "./ApprovalPrompt.js";

/** One line in the transcript. Static items are printed once and never re-rendered. */
type Entry =
  | { id: number; kind: "user" | "assistant" | "info" | "error"; text: string }
  | { id: number; kind: "tool"; name: string; args: string }
  | { id: number; kind: "result"; text: string };

let nextId = 0;
const entry = (e: Omit<Entry, "id"> & Record<string, unknown>) => ({ ...e, id: nextId++ }) as Entry;

/** A tool call waiting on the user, plus the function that unblocks the agent. */
type Pending = { call: ToolCall; resolve: (d: Decision) => void };

interface AppProps {
  /** Builds the agent once, given a way to ask the human for approval. */
  createAgent: (askHuman: Approver) => Agent;
  logPath: string;
  yolo: boolean;
}

export function App({ createAgent, logPath, yolo }: AppProps) {
  const { exit } = useApp();
  const [pending, setPending] = useState<Pending | null>(null);
  // The agent awaits this promise; the ApprovalPrompt resolves it.
  const [agent] = useState(() =>
    createAgent((call) => new Promise((resolve) => setPending({ call, resolve }))),
  );

  function decide(d: Decision) {
    pending?.resolve(d);
    setPending(null);
    if (d === "deny") add({ kind: "info", text: `Denied ${pending?.call.name}` });
    if (d === "always") add({ kind: "info", text: `${pending?.call.name} is now auto-approved for this session` });
  }
  const [entries, setEntries] = useState<Entry[]>([
    entry({ kind: "info", text: `Yoken · ${agent.provider.name}/${agent.provider.model}` }),
    entry({ kind: "info", text: `Session log: ${logPath}` }),
    entry({ kind: "info", text: "Commands: /context  /cost  /clear  /exit   ·   Ctrl+O toggles context panel" }),
    ...(yolo ? [entry({ kind: "error", text: "--yolo: all tools run WITHOUT asking." })] : []),
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [showContext, setShowContext] = useState(false);
  const [lastTurn, setLastTurn] = useState<Usage>({ inputTokens: 0, outputTokens: 0 });

  const add = (e: Omit<Entry, "id"> & Record<string, unknown>) => setEntries((xs) => [...xs, entry(e)]);

  useInput((ch, key) => {
    if (key.ctrl && ch === "o") setShowContext((v) => !v);
    if (key.ctrl && ch === "c") exit();
  });

  async function submit(value: string) {
    const text = value.trim();
    setInput("");
    if (!text || busy) return;

    if (text === "/exit") return exit();
    if (text === "/context") return setShowContext((v) => !v);
    if (text === "/clear") {
      agent.messages = [];
      return add({ kind: "info", text: "Conversation cleared (context is now empty)." });
    }
    if (text === "/cost") {
      const t = agent.total;
      return add({ kind: "info", text: `Total tokens · in ${t.inputTokens} · out ${t.outputTokens}` });
    }

    add({ kind: "user", text });
    setBusy(true);
    try {
      await agent.send(text, {
        onDelta: (d) => setStreaming((s) => s + d),
        onText: (t) => {
          setStreaming("");
          add({ kind: "assistant", text: t });
        },
        onToolCall: (name, args) => {
          setStreaming("");
          add({ kind: "tool", name, args: JSON.stringify(args) });
        },
        onToolResult: (_, r) => add({ kind: "result", text: r }),
        onUsage: (u) => setLastTurn(u),
      });
    } catch (e: any) {
      add({ kind: "error", text: e.message });
    }
    setStreaming("");
    setBusy(false);
  }

  return (
    <Box flexDirection="column">
      <Static items={entries}>{(e) => <EntryView key={e.id} e={e} />}</Static>

      {streaming && (
        <Box marginY={1}>
          <Text>{streaming}</Text>
        </Box>
      )}

      {showContext && <ContextPanel agent={agent} />}

      {pending ? (
        <ApprovalPrompt call={pending.call} onDecide={decide} />
      ) : (
      <Box borderStyle="round" borderColor={busy ? "yellow" : "green"} paddingX={1}>
        {busy ? (
          <Text color="yellow">
            <Spinner type="dots" /> {streaming ? "writing…" : "thinking…"}
          </Text>
        ) : (
          <>
            <Text color="green">{"> "}</Text>
            <TextInput value={input} onChange={setInput} onSubmit={submit} placeholder="Ask Yoken to build something…" />
          </>
        )}
      </Box>
      )}

      <StatusBar agent={agent} lastTurn={lastTurn} showContext={showContext} />
    </Box>
  );
}

function EntryView({ e }: { e: Entry }) {
  switch (e.kind) {
    case "user":
      return <Box marginTop={1}><Text color="green" bold>{"> "}{e.text}</Text></Box>;
    case "assistant":
      return <Box marginY={1}><Text>{e.text}</Text></Box>;
    case "tool":
      return <Text color="yellow">{"  → "}<Text bold>{e.name}</Text> <Text dimColor>{truncate(e.args, 160)}</Text></Text>;
    case "result":
      return <Text dimColor>{indent(truncate(e.text, 400))}</Text>;
    case "error":
      return <Text color="red">✖ {e.text}</Text>;
    default:
      return <Text dimColor>{e.text}</Text>;
  }
}

/** The transparency panel: a summary of exactly what the model will see next turn. */
function ContextPanel({ agent }: { agent: Agent }) {
  const chars = (s: string) => s.length;
  const roles = agent.messages.reduce<Record<string, number>>((acc, m) => ((acc[m.role] = (acc[m.role] ?? 0) + 1), acc), {});
  const recent = agent.messages.slice(-6);
  return (
    <Box flexDirection="column" borderStyle="single" borderColor="cyan" paddingX={1}>
      <Text color="cyan" bold>Context window (what the model sees)</Text>
      <Text>System prompt: <Text dimColor>{chars(agent.system)} chars</Text></Text>
      <Text>Tools: <Text dimColor>{agent.tools.map((t) => t.name).join(", ")}</Text></Text>
      <Text>Messages: <Text dimColor>{agent.messages.length} ({Object.entries(roles).map(([r, n]) => `${r} ${n}`).join(", ") || "none"})</Text></Text>
      <Text color="cyan">Last {recent.length} messages:</Text>
      {recent.map((m, i) => (
        <Text key={i} dimColor>
          {"  "}[{m.role}] {truncate((m.content || m.toolCalls?.map((c) => `→${c.name}`).join(" ") || "").replace(/\s+/g, " "), 100)}
        </Text>
      ))}
      <Text dimColor>Full raw request is in the session log. Ctrl+O to hide.</Text>
    </Box>
  );
}

function StatusBar({ agent, lastTurn, showContext }: { agent: Agent; lastTurn: Usage; showContext: boolean }) {
  const t = agent.total;
  return (
    <Box justifyContent="space-between" paddingX={1}>
      <Text dimColor>{agent.provider.name}/{agent.provider.model}</Text>
      <Text dimColor>
        turn {lastTurn.inputTokens}↑ {lastTurn.outputTokens}↓ · total {t.inputTokens}↑ {t.outputTokens}↓ · {agent.messages.length} msgs
        {showContext ? " · ctx ●" : ""}
      </Text>
    </Box>
  );
}

const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
const indent = (s: string) => s.split("\n").map((l) => "    " + l).join("\n");
