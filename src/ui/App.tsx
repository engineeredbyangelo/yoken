import { Box, Static, Text, useApp, useInput } from "ink";
import { useState } from "react";
import type { Agent } from "../agent.js";
import { findCommand } from "../commands.js";
import type { Approver, Decision, ToolCall } from "../types.js";
import { ApprovalPrompt } from "./ApprovalPrompt.js";
import { ContextPanel } from "./ContextPanel.js";
import { InputBar } from "./InputBar.js";
import { StatusBar } from "./StatusBar.js";
import { glyph, theme } from "./theme.js";
import { EntryView, summarizeArgs, type Entry } from "./Transcript.js";

/** A tool call waiting on the user, plus the function that unblocks the agent. */
type Pending = { call: ToolCall; resolve: (d: Decision) => void };
type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "id"> : never) : never;

interface AppProps {
  /** Builds the agent once, given a way to ask the human for approval. */
  createAgent: (askHuman: Approver) => Agent;
  logPath: string;
  yolo: boolean;
  /** Optional one-line tip under the banner (e.g. "no API key found"). */
  hint?: string;
}

let nextId = 0;

export function App({ createAgent, logPath, yolo, hint }: AppProps) {
  const { exit } = useApp();
  const [pending, setPending] = useState<Pending | null>(null);
  const [agent] = useState(() => createAgent((call) => new Promise((resolve) => setPending({ call, resolve }))));
  const [entries, setEntries] = useState<Entry[]>(() => [
    { id: nextId++, kind: "banner", provider: agent.provider.name, model: agent.provider.model, hint, yolo },
  ]);
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [showContext, setShowContext] = useState(false);

  const add = (e: NewEntry) => setEntries((xs) => [...xs, { ...e, id: nextId++ } as Entry]);
  const print = (text: string) => add({ kind: "info", text });

  useInput((ch, key) => {
    if (key.ctrl && ch === "o") setShowContext((v) => !v);
  });

  function decide(d: Decision) {
    if (!pending) return;
    pending.resolve(d);
    setPending(null);
    if (d === "deny") add({ kind: "error", text: `denied ${pending.call.name}` });
    if (d === "always") print(`${glyph.info} ${pending.call.name} auto-approved for this session`);
  }

  async function submit(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;

    if (text.startsWith("/")) {
      const cmd = findCommand(text);
      if (cmd) cmd.run({ agent, logPath, print, exit, toggleContext: () => setShowContext((v) => !v) });
      else add({ kind: "error", text: `Unknown command ${text}. Type /help` });
      return;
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
          add({ kind: "tool", name, summary: summarizeArgs(name, args as Record<string, unknown>) });
        },
        onToolResult: (_, r) => add({ kind: "result", text: r }),
      });
    } catch (e: any) {
      add({ kind: "error", text: e.message });
    } finally {
      setStreaming("");
      setBusy(false);
    }
  }

  return (
    <Box flexDirection="column">
      <Static items={entries}>{(e) => <EntryView key={e.id} e={e} />}</Static>

      {streaming && (
        <Box marginTop={1}>
          <Text color={theme.accent}>{glyph.assistant} </Text>
          <Text>{streaming}</Text>
        </Box>
      )}

      {showContext && <ContextPanel agent={agent} />}

      {pending ? (
        <ApprovalPrompt call={pending.call} onDecide={decide} />
      ) : (
        <InputBar busy={busy} streaming={!!streaming} onSubmit={submit} />
      )}

      <StatusBar agent={agent} />
    </Box>
  );
}
