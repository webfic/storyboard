# Storyboard

한국어: [`README.md`](README.md)

Storyboard writes a full-length novel as a chain of **small, verifiable steps**. It starts from a
project contract (genre, audience, point of view, length) and goes through character and background
cards, a synopsis and chapter plan, scene seeds, scene drafts, review and revision, and manuscript
assembly. Every step is a file in the work's repository, so any stage can be inspected, undone and
rerun. The core is not one giant prompt but scene-by-scene generation that is fed the previous
prose, the facts written on the cards, and a story-state ledger.

Two apps share one engine. A work is a git repository, and the AI key is the writer's own
(`~/.storyboard/secrets.json`). Claude Max subscribers can create that key with the monthly API
credits their plan includes: [`API_KEY_GUIDE.md`](API_KEY_GUIDE.md) (Korean).

| App | For | What it offers |
|---|---|---|
| **CLI** `storyboard` | Terminal users and AI agents                       | The reference implementation; every feature is one command away |
| **Desktop app** (in development) | Writers who want cards, scenes and the studio in a window | Studio chat, card and scene lists, draft generation, settings; not released yet |

## Install

**CLI** — needs Node 20 or newer:

```bash
curl -fsSL https://raw.githubusercontent.com/webfic/storyboard/main/scripts/install.sh | bash
```

**Desktop app** — a first skeleton for development, not shipped as an installer yet. From a checkout,
run `npm ci`, then `npm run start --workspace storyboard-desktop` to open the window, and pick a work
folder made by `storyboard init` through «파일 → 작품 열기…» (File → Open work). The last work opened is
remembered in `~/.storyboard/desktop.json`. The four tabs on the left are 스튜디오 (the studio chat,
with the open card's pending proposals and its interview), 카드 (the character and background cards),
씬 (the scene list; generate a draft) and 설정 (providers, keys, task models and settings); settings
are the same `~/.storyboard/config.json` and `secrets.json` the CLI uses.

The VS Code extension is no longer built. Earlier releases still carry their `.vsix`.

## One cycle

```bash
storyboard init --title "Night Passage" --genre mystery --pov third-limited --target-words 300000
storyboard setup                      # provider and key (claude, openai, google, grok, ollama)
storyboard card create character "a taciturn seventeen-year-old archer, Hana"   # one line → a card the studio fills
storyboard outline generate           # contract → synopsis and chapter plan
storyboard scene seed                 # chapter plan → scene/NNN-slug.card/
storyboard scene plot --all           # event beats for every scene
storyboard draft generate 001-prologue # skeleton → dialogue → section expansion → checks → review and revise
storyboard draft check continuity 001-prologue
storyboard manuscript assemble        # draft/NNN-slug.md → manuscript
```

Cards and scenes are bundle folders, `<kind>/<slug>.card/` (a `card.yaml` header plus a
`statements.yaml` of statements), and a scene's number comes from its place in
`.storyboard/structure.yaml`. A scene can be named `001-prologue`, `1` or `prologue`. A 0.15 work is
not opened (there is no conversion); keep using 0.15.x for it. Do not open a 0.16 work with 0.15.x
either: its lists look empty and `status` prints a schema error.

`storyboard novel generate` runs all of it without approvals. When the run budget
(`budget.run.limitUsd`) is reached it finishes the scene in progress and stops; running it again
continues. A run that failed or whose process was cut off continues too when run again. At a
terminal it asks whether to continue or start over, and starting over still keeps the outline and
scene cards that exist. A new work also gets an `AGENTS.md`, so an agent such as Claude Code goes through these
commands instead of writing the prose itself.

## Repository layout

An npm-workspaces monorepo. Packages expose TypeScript source with no build step; the apps bundle them.

| Workspace | Name | Role |
| --- | --- | --- |
| [`apps/desktop`](apps/desktop/) | `storyboard-desktop` | The desktop app (Electron): in development, not released yet |
| [`apps/cli`](apps/cli/) | `@storyboard/cli` | The CLI (`storyboard`): the headline product and reference implementation |
| [`packages/story-app`](packages/story-app/) | `@storyboard/story-app` | The composition root and manager facades every app shares, and every domain's flow: cards, scenes, planning, memory, drafts (with the scene runner), studio, interviews, notes, the manuscript, the workspace folder and the novel pipeline |
| [`packages/story-*`](packages/) | `@storyboard/story-*` | Module packages: cards, scenes, planning, memory, drafts (the scene pipeline's stages), notes, interviews, studio, the workspace folder and the novel run record, plus the cache database and the host ports |
| [`packages/story-format`](packages/story-format/) | `@storyboard/story-format` | Element vocabulary and file format (schemas, codecs, path conventions, shared fixtures); the screens read it too |
| [`packages/story-contracts`](packages/story-contracts/) | `@storyboard/story-contracts` | AI contracts and catalogs, the records modules hand between them; the screens read it too |
| [`packages/story-rpc`](packages/story-rpc/) | `@storyboard/story-rpc` | The RPC contract between the screens and the engine |
| [`packages/story-ui`](packages/story-ui/) | `@storyboard/story-ui` | The screens (React, browser-safe): they speak to the engine only through the RPC contract, over a transport the app hands in |
| [`packages/story-rpc-host`](packages/story-rpc-host/) | `@storyboard/story-rpc-host` | Answers the screens' RPC calls with the engine's manager verbs |
| [`packages/story-model`](packages/story-model/) | `@storyboard/story-model` | Pure policies, path rules, the storage contracts modules share |
| [`packages/story-ai`](packages/story-ai/) | `@storyboard/story-ai` | AI engine: provider registry, prompt catalog, ports |
| [`packages/story-settings`](packages/story-settings/) | `@storyboard/story-settings` | How the shared home (`~/.storyboard`) is read: config layers and the secrets file, and the config schema |
| [`packages/story-host-node`](packages/story-host-node/) | `@storyboard/story-host-node` | Node host adapters: file system, workspace locator, cache database, host process, the config and secrets files and their watchers. The only package that uses Node |

## Development

```bash
npm ci            # install every workspace from the root
npm run lint      # architecture checks, eslint, tsc, prettier for every workspace
npm test          # the package, desktop app and CLI tests; they run on the mock provider, no API key needed
npm run build     # bundle the desktop app and the CLI
npm run cli:build      # bundle the CLI (apps/cli/dist/)
npm run start --workspace storyboard-desktop   # build the desktop app and open its window
```

Usage lives in the [CLI](apps/cli/README.md) README;
the structure and file formats of a work in
[`ARCHITECTURE.md`](ARCHITECTURE.md) (Korean); the release process in [`RELEASE.md`](RELEASE.md).

## Contributing

Storyboard aims to be a tool many writers use and the people who use it grow together. Pull
requests that change or add features are actively welcome, not just bug fixes — new providers,
pipeline stages and screen improvements alike. Telling us in an issue what got in your way or what
you wish it did is a contribution too. For a larger change, agreeing on the direction in an issue
first gets it merged faster.

Start with [`CONTRIBUTING.md`](CONTRIBUTING.md) and the `good first issue` and `help wanted` labels.
Contributions written with AI agents are accepted. Security problems follow
[`SECURITY.md`](SECURITY.md).

## License

Apache License 2.0 — [`LICENSE`](LICENSE)
