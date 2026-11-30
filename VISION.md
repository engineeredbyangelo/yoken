# Yoken — Product Vision

> Yoken is an open source harness that helps humans work better with AI agents.

## One-liner
A transparent, hackable, open-source CLI coding agent that shows you exactly how agents work, so you become a better agentic engineer.

## Positioning
- **Glass box:** Nothing is hidden. You can see every prompt, context window, tool call, token and dollar.
- **Hackable reference:** The core is small and readable, written to be forked and modified.
- **Audience:** Individuals building with coding agents, from beginner to senior engineer.
- **Runs in:** CLI (terminal UI).
- **Models:** Model-agnostic (Anthropic, OpenAI, Google, OpenRouter, Ollama/local).
- **License:** Pure OSS (MIT).

## Principles
1. **Show, don't hide.** Every request sent to the model can be inspected.
2. **Small core.** Target under ~2k lines. A new reader should understand it in an afternoon.
3. **Everything is a plugin.** Tools, providers and UI panels are swappable.
4. **Docs teach concepts.** Each module explains the agent pattern it implements.
5. **Local-first.** Sessions are stored as plain files you own.

## MVP scope
1. **Agent loop:** chat → model → tool calls → results → repeat.
2. **Core tools:** read, write, edit, bash.
3. **Provider layer:** one interface with 2–3 adapters (e.g. Anthropic, OpenAI-compatible, Ollama).
4. **Context inspector:** `/context` shows the exact payload for the current turn (system prompt, messages, tools, token counts).
5. **Session log + replay:** each session is saved as JSONL. `harness replay <file>` steps through it turn by turn.
6. **Cost/token meter:** a live display for each turn and the whole session.

## Post-MVP ideas
- Session diff (compare two runs of the same task)
- Model A/B on the same prompt
- Prompt lint / feedback
- Custom tool SDK + examples
- Eval harness for personal benchmarks
- Shareable session exports

## Open questions

- ~~Language~~ → TypeScript
- TUI library choice
- ~~License~~ → MIT
