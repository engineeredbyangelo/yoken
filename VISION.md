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

## MVP scope (shipped in v0.2)
1. **Agent loop:** chat → model → tool calls → results → repeat. ✅
2. **Core tools:** read, write, edit, bash, with approval prompts for anything that changes your system. ✅
3. **Provider layer:** one interface with adapters for Anthropic, OpenAI-compatible APIs (incl. OpenRouter, Ollama) and an offline demo. ✅
4. **Context inspector:** `/context` (ctrl+o) summarizes what the model will see next: system prompt, tools and recent messages. Every message, request and approval is in the session log. ✅
5. **Session log + replay:** each session is saved as JSONL in `~/.yoken/sessions/`; `yoken replay <file>` prints it back. ✅
6. **Token meter:** totals in the status bar and via `/cost`. ✅ Dollar costs are not shown yet.

## Post-MVP ideas
- Session diff (compare two runs of the same task)
- Model A/B on the same prompt
- Prompt lint / feedback
- Custom tool SDK + examples
- Eval harness for personal benchmarks
- Shareable session exports

## Decisions
- Language: TypeScript
- Terminal UI: Ink (React for the terminal)
- License: MIT
- Distribution: prebuilt package on GitHub Releases, installed with `install.sh`

## Open questions
- Dollar costs: per-model pricing table, or leave to providers?
- Publish to npm as `yoken`?
- Step-through replay (turn by turn, with the context at each step)
