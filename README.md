# Yoken

[![CI](https://github.com/engineeredbyangelo/yoken/actions/workflows/ci.yml/badge.svg)](https://github.com/engineeredbyangelo/yoken/actions/workflows/ci.yml)

> An open source harness that helps humans work better with AI agents.

Yoken is a **transparent, hackable** coding agent for your terminal. You can see every prompt, tool call and token, and the core is small enough to read in an afternoon.

## Install
Requires Node.js 20+.

```bash
curl -fsSL https://raw.githubusercontent.com/engineeredbyangelo/yoken/main/install.sh | bash
```

Or with npm directly:
```bash
npm install -g https://github.com/engineeredbyangelo/yoken/releases/latest/download/yoken.tgz
```

## Use
```bash
yoken                      # start (no API key? it opens the offline demo)
yoken -p anthropic         # pick a provider
yoken -p ollama -m llama3  # local model
yoken --help
```

| Provider | Needs |
|---|---|
| `anthropic` | `ANTHROPIC_API_KEY` |
| `openai` | `OPENAI_API_KEY` (optional `OPENAI_BASE_URL` for other OpenAI-compatible servers) |
| `openrouter` | `OPENROUTER_API_KEY` (default model `anthropic/claude-sonnet-4.5`; pick any with `-m`) |
| `ollama` | a running Ollama (optional `OLLAMA_BASE_URL`) |
| `demo` | nothing: scripted, offline |

With no `--provider`, Yoken uses Anthropic, OpenAI or OpenRouter (in that order) if a key is set, otherwise the demo.

### Inside Yoken
Type `/` to see commands, and press Tab to complete one.

| | |
|---|---|
| `/help` | commands and shortcuts |
| `/context` · `ctrl+o` | what the model sees right now |
| `/cost` | token usage |
| `/clear` | fresh conversation |
| `/session` | where this session is logged |
| `/exit` · `ctrl+c` | quit |

### Approvals
`write`, `edit` and `bash` ask before running and show the exact command or diff: **y** allow · **n** deny · **a** always allow that tool. If you deny, the model is told and can change course. `--yolo` skips prompts.

### Sessions
Every message, request and approval is saved to `~/.yoken/sessions/*.jsonl`. Each message is stored once; request entries hold everything else (model, system prompt, tools) plus a message count. Replay with `yoken replay <file>`.

## Hack on it
```bash
git clone https://github.com/engineeredbyangelo/yoken && cd yoken
npm install
npm run dev -- -p demo
npm run check    # typecheck + tests + build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

Code map (read in this order):
1. `src/types.ts`: what an agent is (messages + tools)
2. `src/agent.ts`: the agent loop
3. `src/tools/index.ts`: read / write / edit / bash
4. `src/permissions.ts`: approval policies
5. `src/providers/`: one adapter per model API (`toolArgs.ts` handles broken tool-call JSON)
6. `src/config.ts` · `src/commands.ts` · `src/replay.ts`: CLI flags, slash commands, session replay
7. `src/ui/`: Ink components (`App.tsx` wires them together)

## License
MIT
