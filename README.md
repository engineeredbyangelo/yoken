# Yoken

[![CI](https://github.com/engineeredbyangelo/yoken/actions/workflows/ci.yml/badge.svg)](https://github.com/engineeredbyangelo/yoken/actions/workflows/ci.yml)

> An open source harness that helps humans work better with AI agents.

Yoken is a **transparent, hackable** coding agent for your terminal. You can see every prompt, tool call and token, and the core is small enough to read in an afternoon.

## Install
Requires Node.js 20+ on macOS or Linux. On Windows, run it inside [WSL](https://learn.microsoft.com/windows/wsl/install).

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

**Local OpenAI-compatible servers** (LM Studio, vLLM, llama.cpp, …) usually need no key, but Yoken still expects one to be set. Any value works:
```bash
OPENAI_API_KEY=none OPENAI_BASE_URL=http://localhost:1234/v1 yoken -p openai -m <model-id>
```

### Inside Yoken
Type `/` to see commands, and press Tab to complete one.

| | |
|---|---|
| `/help` | commands and shortcuts |
| `/context` · `ctrl+o` | what the model sees right now |
| `/reasoning` · `ctrl+t` | the model's full reasoning for the latest turn |
| `esc` | cancel the running turn (including a running command) |
| `/cost` | token usage |
| `/clear` | fresh conversation |
| `/session` | where this session is logged |
| `/exit` · `ctrl+c` | quit |

### Approvals
`write`, `edit` and `bash` ask before running and show the exact command or diff: **y** allow · **n** deny · **a** always allow that tool. A deny ends the turn: the model waits for you to say what to do instead. `--yolo` skips prompts. Every file change is also shown as a diff in the transcript, auto-approved ones included.

### Reasoning
Reasoning models (DeepSeek, Qwen, GLM, local thinking models, …) think before they answer. While they do, Yoken shows the newest lines of that thinking live. Afterwards it folds into one line, `✻ Thought for 14s · 850 words · ctrl+t to read`; press **ctrl+t** (or type `/reasoning`) to read all of it. Reasoning is saved in the session log but never sent back to the model. It appears when the model shares it; not every model does.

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
