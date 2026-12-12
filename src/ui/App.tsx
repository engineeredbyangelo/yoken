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
  /** The model's reasoning as it streams in; shown live, then collapsed into the transcript. */
  const [thinking, setThinking] = useState("");
  /** When the reasoning started, and when the answer began (thinking time = the gap). */
  const thinkingTime = useRef<{ start: number; end?: number } | null>(null);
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

  /** "See more": prints the full reasoning of the latest turn into the transcript. */
  function showReasoning() {
    const steps = agent.lastReasoning();
    if (!steps.length) return print(`${glyph.info} No reasoning for the latest turn. Not every model shares its thinking.`);
    for (const text of steps) add({ kind: "reasoning", text, full: true });
  }

  useInput((ch, key) => {
    if (key.ctrl && ch === "o") setShowContext((v) => !v);
    if (key.ctrl && ch === "t") showReasoning();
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
      if (cmd) cmd.run({ agent, logPath, print, exit, showReasoning, toggleContext: () => setShowContext((v) => !v) });
      else add({ kind: "error", text: `Unknown command ${text}. Type /help` });
      return;
    }

    add({ kind: "user", text });
    setBusy(true);
    const controller = new AbortController();
    setTurn(controller);
    try {
      await agent.send(text, {
        onDelta: (d) => {
          if (thinkingTime.current) thinkingTime.current.end ??= Date.now();
          setStreaming((s) => s + d);
        },
        onReasoningDelta: (d) => {
          thinkingTime.current ??= { start: Date.now() };
          setThinking((s) => s + d);
        },
        onReasoning: (text) => {
          const t = thinkingTime.current;
          const seconds = t ? Math.round(((t.end ?? Date.now()) - t.start) / 1000) : undefined;
          add({ kind: "reasoning", text, full: false, seconds });
          thinkingTime.current = null;
          setThinking("");
        },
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
      setThinking("");
      thinkingTime.current = null;
      setBusy(false);
      setTurn(null);
    }
  }

  return (
    <Box flexDirection="column">
      <Static items={entries}>{(e) => <EntryView key={e.id} e={e} />}</Static>

      {thinking && !streaming && <LiveThinking text={thinking} />}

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

/** How much of the newest reasoning stays on screen while the model thinks (about three lines). */
const LIVE_CHARS = 240;

/** The tail of the reasoning as it streams in: enough to follow along, never a wall of text. */
function LiveThinking({ text }: { text: string }) {
  const flat = text.replace(/\s+/g, " ").trim();
  const tail = flat.length > LIVE_CHARS ? `…${flat.slice(-LIVE_CHARS)}` : flat;
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color={theme.muted}>{glyph.thinking} thinking</Text>
      <Box paddingLeft={2}>
        <Text color={theme.muted} dimColor>{tail}</Text>
      </Box>
    </Box>
  );
}
