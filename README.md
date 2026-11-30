# Yoken

> An open source harness that helps humans work better with AI agents.

Yoken is a **transparent, hackable** CLI coding agent. You can see every prompt, tool call and token, and the core is small enough to read in an afternoon.

## Quick start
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

Set `YOKEN_MODEL` to override the model.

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
4. `src/providers/`: translating to each model API
5. `src/cli.tsx` + `src/ui/App.tsx`: the Ink terminal UI

## License
MIT
