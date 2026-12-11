import { Box, Static, Text, useApp, useInput } from "ink";
import { useRef, useState } from "react";
import type { Agent } from "../agent.js";
import { findCommand } from "../commands.js";
import { previewChange, type FilePreview } from "../diff.js";
import { CancelledError } from "../providers/stream.js";
import type { Approver, Decision, ToolCall } from "../types.js";
import { ApprovalPrompt } from "./ApprovalPrompt.js";
import { ContextPanel } from "./ContextPanel.js";
import { InputBar } from "./InputBar.js";
import { StatusBar } from "./StatusBar.js";
import { glyph, theme } from "./theme.js";
import { EntryView, summarizeArgs, type Entry } from "./Transcript.js";
import type { WelcomeInfo } from "./Welcome.js";

/** A tool call waiting on the user, plus the function that unblocks the agent. */
type Pending = { call: ToolCall; resolve: (d: Decision) => void };
/** Omit applied to each member of a union separately (plain Omit would merge them). */
type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
type NewEntry = WithoutId<Entry>;

interface AppProps {
  /** Builds the agent once, given a way to ask the human for approval. */
  createAgent: (askHuman: Approver) => Agent;
  welcome: WelcomeInfo;
}

let nextId = 0;

export function App({ createAgent, welcome }: AppProps) {
  const { logPath } = welcome;
  const { exit } = useApp();
  const [pending, setPending] = useState<Pending | null>(null);
  const [agent] = useState(() => createAgent((call) => new Promise((resolve) => setPending({ call, resolve }))));
  const [entries, setEntries] = useState<Entry[]>(() => [
    { id: nextId++, kind: "welcome", info: welcome },
  ]);
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [showContext, setShowContext] = useState(false);
  /**
   * The file change the current write/edit call is about to make. Captured before the tool
   * runs (the diff needs the old content) and shown once it succeeds, so every change stays
   * in the transcript, auto-approved ones included.
   */
  const change = useRef<{ tool: string; path: string; preview: FilePreview } | null>(null);
  /** Aborts the running turn; set while the agent is busy. */
  const [turn, setTurn] = useState<AbortController | null>(null);

  const add = (e: NewEntry) => setEntries((xs) => [...xs, { ...e, id: nextId++ }]);
  const print = (text: string) => add({ kind: "info", text });

  useInput((ch, key) => {
    if (key.ctrl && ch === "o") setShowContext((v) => !v);
    // Esc cancels the running turn. While an approval is open, Esc means "deny" instead.
    if (key.escape && turn && !pending) turn.abort();
  });

  function decide(d: Decision) {
    if (!pending) return;
    pending.resolve(d);
    setPending(null);
    if (d === "deny") add({ kind: "error", text: `denied ${pending.call.name}. Turn ended: tell the model what to do instead.` });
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
    const controller = new AbortController();
    setTurn(controller);
    try {
      await agent.send(text, {
        onDelta: (d) => setStreaming((s) => s + d),
        onText: (t) => {
          setStreaming("");
          add({ kind: "assistant", text: t });
        },
        onToolCall: (name, args) => {
          setStreaming("");
          add({ kind: "tool", name, summary: summarizeArgs(name, args) });
          const preview = previewChange(name, args);
          change.current = preview && { tool: name, path: String(args.path), preview };
        },
        onToolResult: (_, r) => {
          // Only a change that happened: not after a denial, a skip or a tool error.
          if (change.current && /^(Wrote|Edited) /.test(r)) add({ kind: "change", ...change.current });
          change.current = null;
          add({ kind: "result", text: r });
        },
      }, controller.signal);
    } catch (e: any) {
      if (e instanceof CancelledError) print(`${glyph.info} Cancelled. Send a message to continue.`);
      else add({ kind: "error", text: e.message });
    } finally {
      setStreaming("");
      setBusy(false);
      setTurn(null);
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
