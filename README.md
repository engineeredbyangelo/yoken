# Yoken

> An open source harness that helps humans work better with AI agents.

Yoken is a **transparent, hackable** CLI coding agent. You can see every prompt, tool call and token, and the core is small enough to read in an afternoon.

## Quick start
No API key? Try the offline demo model first:
```bash
npm install
YOKEN_PROVIDER=demo npm run dev
```

With a real model:
```bash
npm install
export ANTHROPIC_API_KEY=sk-...        # or see Providers below
npm run dev
```

## Providers (model-agnostic)
| `YOKEN_PROVIDER` | Env vars |
|---|---|
| `anthropic` (default) | `ANTHROPIC_API_KEY` |
| `openai` | `OPENAI_API_KEY`, optional `OPENAI_BASE_URL` (OpenRouter etc.) |
| `ollama` | optional `OLLAMA_BASE_URL` |
| `demo` | none (scripted, offline) |

Set `YOKEN_MODEL` to override the model.

## Safety: approvals
Tools that can change your system (`write`, `edit`, `bash`) ask before running and show you the exact command or diff:
- `y` allow once · `n` deny (the model is told and can change course) · `a` always allow that tool this session
- `read` never asks.
- `npm run dev -- --yolo` skips all prompts. Use with care.

Every decision is recorded in the session log.

## Commands
- `/context` or `Ctrl+O`: toggle the context panel (what the model sees)
- `/clear`: empty the conversation context
- `/cost`: show total token usage
- `/exit`: quit
- `yoken replay <file.jsonl>`: replay a saved session (logs are in `~/.yoken/sessions/`)

## Code map (read in this order)
1. `src/types.ts`: what an agent is (messages + tools)
2. `src/agent.ts`: the agent loop
3. `src/tools/index.ts`: read / write / edit / bash
4. `src/permissions.ts`: approval policies
5. `src/providers/`: translating to each model API
6. `src/cli.tsx` + `src/ui/App.tsx`: the Ink terminal UI

## License
MIT
