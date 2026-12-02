# Contributing to Yoken

Thanks for helping! Yoken's goal is to help people understand and work better with AI agents, so **readable code matters as much as working code**.

## Setup
```bash
git clone https://github.com/engineeredbyangelo/yoken && cd yoken
npm install
npm run dev -- -p demo     # run from source with the offline demo model
```

## Before you open a PR
```bash
npm run check              # typecheck + tests + build (the same as CI)
```

## Principles
1. **Small and readable.** Prefer clear code over clever code. If a newcomer can't follow it, simplify it.
2. **Transparent.** Never hide what is sent to the model or what a tool does.
3. **Few dependencies.** Add one only if it saves a lot of code. Say why in the PR.
4. **Core stays UI-free.** `agent.ts`, `tools/`, `providers/` and `permissions.ts` must not import from `ui/`.
5. **Tested.** New behavior in the core needs a test in `test/`.

## Common changes
| You want to… | Do this |
|---|---|
| Add a tool | Add a `ToolDef` in `src/tools/index.ts`. Set `requiresApproval: true` if it changes files or runs commands. |
| Add a provider | Add an adapter in `src/providers/`, register it in `providers/index.ts` and `PROVIDERS` in `config.ts`, and add a streaming test. |
| Add a slash command | Add one object to `COMMANDS` in `src/commands.ts`. `/help` and the hints pick it up automatically. |
| Change colors | Edit `src/ui/theme.ts` (and `ui/logo.ts` for the wordmark). |

## Tests
Tests use Node's built-in runner (`node:test`), so no extra frameworks are needed. Shared fakes live in `test/helpers.ts`: a scripted provider, fake tools, an in-memory log and a streaming `fetch` mock.

## Releasing (maintainers)
1. `npm version <patch|minor|major>`: bumps `package.json` and creates a tag
2. `git push --follow-tags`

The Release workflow checks the tag matches `package.json`, runs `npm run check`, and publishes `yoken.tgz` to GitHub Releases, which is what `install.sh` installs.

## License
By contributing, you agree your contributions are licensed under the MIT License.
