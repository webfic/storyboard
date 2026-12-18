# AGENTS.md

This document gives AI coding agents the project-specific context needed to work effectively in `storyboard`.

## Project Identity

`storyboard` is three apps over one engine: a CLI (`apps/cli`, the headline product and reference implementation), a desktop app (`apps/desktop`, Electron) whose window draws the shared screens, and a phone app (`apps/mobile`, a PWA) whose web worker runs the engine and whose page draws the same screens. Cline (a local checkout) is a reference for patterns, but do not copy implementation details blindly.

## Current Status

Existing source and tests are authoritative.

Keep changes incremental and preserve behavior.

Treat `scene/NNN-slug.card/ → draft/NNN-slug.md`, cards with their fact statements, and draft checks as the first working slice of a larger autonomous fiction pipeline rather than the final product boundary.

Both apps write through the same codecs, so a card the desktop app writes and one the terminal writes serialize to identical bytes — the shared fixtures in `packages/story-format/test/fixtures/` are the round-trip guard for that claim.

## Source of Truth

Apply this priority when instructions conflict:

1. The user's latest explicit instruction.
2. Existing source files and tests.
3. The root `package.json` (scripts, the one version) and each workspace's `package.json`.
4. Tracked product and architecture documentation.
5. `.claude/rules/` and `AGENTS.md` for AI-agent working rules.
6. `CLAUDE.md` as the Claude Code rule index.

- `.claude/rules/agent-behavior.md` applies the Karpathy-inspired agent rules: surface assumptions, prefer simple solutions, make surgical changes, and define verifiable success criteria.
- `.claude/rules/architecture.md` defines layer boundaries and the objects-and-functions rule: a module whose functions share one large first parameter becomes a class that owns it, pure computation stays a function, values stay values.
- `.claude/rules/clean-code.md` (and `.cursor/rules/clean-code.mdc`) define clean-code guidance for agents.
- `.claude/rules/coding-standards.md` (and `.cursor/rules/coding-standards.mdc`) define the monorepo-wide structure, naming, typing, and error-handling standards; the reference module is `apps/cli`, with `packages/story-format` as the package-side reference.
- `.claude/rules/comments.md` forbids comments in TypeScript/TSX (only tool directives such as `eslint-disable` and `@ts-expect-error` stay): intent goes into names and explicit types; Cursor loads the same policy from `.cursor/rules/comments-policy.mdc`.
- `.claude/rules/desktop.md` and `.claude/rules/screens.md` (and `.cursor/rules/desktop.mdc`, `.cursor/rules/screens.mdc`) define the desktop app and the screens.

If documents conflict in a way that could change behavior, investigate and ask before editing.

## Core Principles

- This is a CLI and an Electron desktop app over one engine; the CLI is the reference implementation.
- Check `package.json` scripts before running build, lint, test, or packaging commands; from the root, `build`, `lint` and `test` drive every app (`lint` and `test` also the package tests in `tests/packages`), and `check:architecture`, `cli:build` and `version:sync` are the remaining root scripts.
- When updating the project version or release notes, update both `CHANGELOG.md` and `CHANGELOG.en.md` in the same change. The version lives in the root `package.json`; `npm run version:sync` mirrors it into the apps. Never create a release tag without `npm run release:preflight` passing on that commit (see `.claude/rules/release.md`).
- A routine release is cut on `main` by the session that finished the work, following `.claude/skills/prepare-release/SKILL.md` from its first step; a large change also gets its comparison against the last release. The changelogs never reveal a hidden provider (its id, keys, login path, model list, or a phrase that gives it away), the section date is the day the tag is pushed, and a release session writes a defect up for the work session instead of fixing code. Canonical text: `.claude/rules/release.md`.
- Tracked docs at repo root: `ARCHITECTURE.md`, `RELEASE.md`, and `docs/` (`card-parameter-impact.md`, `scene-quality-rubric.md`). The CLI's screen guide is `apps/cli/GUIDE.md` (screenshots in `apps/cli/docs/screenshots/`). Optional local-only `.doc/` (gitignored) for extended plans and ADRs.
- Inspect nearby files and existing conventions before editing.
- For non-trivial work, state assumptions and success criteria before editing; ask when ambiguity could change the implementation.
- Keep changes surgical: every changed line should trace directly to the user's request.
- Keep host-process code (the CLI, the desktop app's main process), shared domain code, and screen code (`story-ui`) separated; in the desktop app, keep the main process, the preload script and the renderer apart.
- Use TypeScript and explicit types for RPC messages, state, and command payloads.
- Prefer small, focused modules over large catch-all files.
- Follow the clean code rules in `.claude/rules/clean-code.md`: optimize for readability, maintainability, testability, and consistent naming/structure.
- A public method or exported function reads as a table of contents: its roles are `private` methods (or small unexported functions outside a class). Aim for 40 lines; eslint fails a function over 60 lines or complexity 20 (`scripts/lint/functionSizeRules.cjs`), except React/Ink, tests and the composition roots.
- Do not introduce secrets, API keys, or user-private values into source control.
- If you reference Cline, adapt the idea to `storyboard` rather than importing unrelated complexity.

## Import aliases

- **`@/`** → that app's own `src/` — defined per app in [`apps/cli`](apps/cli/tsconfig.json) and [`apps/desktop`](apps/desktop/tsconfig.json) (the renderer has its own [`tsconfig.renderer.json`](apps/desktop/tsconfig.renderer.json)).
- **`#novel/`, `#model/`, `#ai/`, `#ui/`, `#rpc-host/`** → each package's own `src/`, declared as Node subpath imports in that package's `package.json` (`story-ui`'s `#ui/` also in its tsconfig `paths`, since `.ts` and `.tsx` mix). Packages must not use `@/`: apps bundle package source through one global alias table, so `@/` inside a package resolves to the *app's* `src/` with no error. A package must not use another package's prefix either.
- Every import of a source module uses the alias, `./sibling` included; a relative path fails the architecture check. Only a data or style file beside its module (`./x.params.json`, `./styles.css`) stays relative.
- Aliases live in each project's `tsconfig.json`; [`scripts/aliases.mjs`](scripts/aliases.mjs) feeds the same table to esbuild, Vite, and Vitest, so no bundler config restates a path.

## Narration and Composition

시점은 `setting.pov`(5값: `first`, `first-retrospective`, `second`, `third-limited`,
`third-omniscient`) 하나로 시작하고, 이름 붙인 서술자가 필요해지면 `narrator/*.card`를 만든다.
카드는 인칭·지식 경계(`witnessed`/`omniscient`/`retrospective`)·시제·초점 인물·목소리를 갖는다.
해석은 **씬 카드 > `chapters.yaml`의 장 > 프로젝트 기본** 순이며, 아무것도 없으면 프롬프트에
시점 지시가 나가지 않는다(기존 작품의 결과가 달라지지 않게 하려는 의도).

구성(`setting.composition`)은 `linear` / `omnibus` / `alternating-pov` / `frame` 네 프리셋이고,
프리셋이 연속성 줄기(`.storyboard/structure.yaml`의 `threads`)와 서술자 카드를 만든다. 줄기는
이야기 상태 원장·장 요약·직전 씬 맥락·페르소나/배경 기억의 스코프다 — 원장은 그 줄기에 속한 씬
번들의 `state.yaml`을 구조 순서로 이은 것이고, 페르소나·배경 기억은 카드 번들의
`memory/<줄기>.yaml`, 씬 대사는 씬 번들의 `dialogue.json`, 장 요약은 캐시 DB의
`chapter_summaries`(줄기별 행)이다. **카드의 사실(`fact` 진술)만 전역으로 공유**된다. 씬 번호는 전역으로 유지되고 원고 조립도 번호순이다.

지식 경계는 이야기 상태 원장의 항목마다 기록된 목격자(`state.yaml`의 `knownBy`, 인물 uuid)로 강제된다.
`witnessed` 서술자의 초점 인물이 목격자에 없으면 그 항목은 프롬프트에서 빠지고, 목격자가 없는
구 버전 항목은 판정할 수 없으므로 통과시킨다. 목격자는 `storyStateUpdate`가 항목마다 이름으로 달고
(없거나 단 이름 중 하나라도 카드와 맞지 않으면 씬 전원), 뼈대와 인물별 대사 다듬기는 인물마다 자기가
목격한 항목만 `[아는 것]`으로 받는다. 전지적 서술이 아니면 뼈대의 공용 `[이야기 상태]`에는 씬 인물 모두가
목격한 항목만 남는다(한 인물만 아는 것은 그 인물의 `[아는 것]`으로만 간다). 씬 카드의 비트는 `cast`·`place`·`time` 좌표를 달 수 있고, 대사
다듬기는 인물 하나에 호출 하나이며 검증은 번호 단위, 재호출은 인물 단위다(끝내 위반한 번호만 뼈대 대사로 남는다).
다듬기는 원장의 관계 변화를 받아 카드의 상대별 말투(`relations[].speech`)보다 앞세운다.

## Domain Boundaries

Keep responsibilities separated by runtime and dependency direction.

### Host Process

The CLI, or the desktop app's main process. Owns:

- App start-up and shutdown, and disposing the engine (`StoryboardApplication.dispose()`).
- Building `StoryboardApplication` from the host adapters and calling its manager verbs.
- File system access, workspace inspection, subprocesses, and external integrations.
- Long-running work and progress reporting.

### Shared Code

Owns:

- The RPC contract between the screens and the host (`story-rpc`).
- Domain records, settings/state interfaces, and validation helpers.
- Runtime-agnostic utilities that do not import `vscode`, `electron`, browser-only APIs, or a Node module or Node global (only `story-host-node` uses Node, and no package imports it).

### Screens

`story-ui`, drawn in the desktop app's renderer. Owns:

- Rendering and local UI interactions.
- Local transient UI state.
- Calling the host through the `IRpcTransport` the app hands in (`callRpc` over the `story-rpc` contract).

The screens must not import Node modules, `electron`, or an engine package. In the desktop app they reach the main process only through the preload bridge (`window.storyboardHost`).

## Current Architecture

The repository is a private npm workspaces monorepo named `storyboard-monorepo`, with workspaces `apps/*`, `packages/*` and `tests/*` and a single root `package-lock.json`. The desktop app is the `storyboard-desktop` workspace at `apps/desktop/`; the CLI `@storyboard/cli` lives at `apps/cli/`; the shared packages' tests, stubs and generation harness are `@storyboard/package-tests` at `tests/packages/`; and the shared packages are the shared vocabulary — `packages/story-format` (the element vocabulary and the file format; browser-safe, imports no package), `packages/story-contracts` (AI contracts and catalogs and the records the modules hand between them; browser-safe), `packages/story-rpc` (the screen RPC contract; browser-safe, only the screen packages and the desktop app import it) and `packages/story-model` (pure policies, the content hash, path rules and the storage contracts the modules share; imports no Node module, but the screens never import it) — the screen packages `packages/story-ui` (the screens: React and tailwind over an injected `IRpcTransport`; browser-safe) and `packages/story-rpc-host` (`ScreenRpcServer` and the `XRpc` handler groups that answer the screens through `story-app`), `packages/story-ai` (AI engine: provider registry, prompts, usage and traces, and the `AiGateway` the flows in `story-app` call; the apps' AI desk `AiManager` lives in `packages/story-app/src/ai/`), `packages/story-cards` (card bundles and their stores, card rules and the ports the modules above implement; the card flow and `CardManager` live in `packages/story-app/src/cards/`), `packages/story-scenes` (scene bundles, story structure, chapter plan, scene numbering; its flow and `SceneManager` live in `packages/story-app/src/scenes/`), `packages/story-memory` (story-state ledger, scene context, chapter summaries, persona/background/dialogue memory and scene cache; the memory flow and `MemoryManager` live in `packages/story-app/src/memory/`), `packages/story-drafts` (the scene generation pipeline's stages, draft stores, revision plans and draft history; draft generation and revision, the scene runner, its stage order and `DraftManager` live in `packages/story-app/src/drafts/`), `packages/story-notes`, `packages/story-interviews` and `packages/story-studio` (note sources and the absorb store, interview strategies, the studio stores; the flows of notes, interviews and the studio live in `packages/story-app/src/<domain>/`), `packages/story-planning` (project contract, outline and scene seed stores, composition presets and the story features read from scenes; the planning flow and `ProjectManager` live in `packages/story-app/src/planning/`), `packages/story-workspace` (the run lock store and the `AGENTS.md` guide text), `packages/story-novel` (the novel run record and review stores), `packages/story-settings` (`ConfigBridge` and `SecretStore` over the shared `~/.storyboard` home's config layers and secrets file, the config schema and the ports the file stores implement; the file stores and watchers are in `packages/story-host-node`; the `SettingsManager` desk the apps call lives in `packages/story-app/src/settings/`), `packages/story-bundles` (the element bundle folders every element kind shares: bundle read/write, the element index and the content hash), `packages/story-cache` (the workspace cache database, its schema, the session, run and journal tables and `WorkspaceCaches`, which opens one database per workspace), `packages/story-host` (the host ports every app implements — file system, workspace locator, logger, SQL database host, usage sink, host process — the capabilities some providers need, `ICliRunner` and `ILoginCallbackServer`, and the folder reader `WorkspaceFiles`), `packages/story-host-node` (the only package that uses Node, imported by no package: the Node implementations of the `story-host` ports every Node host shares — file system, workspace locator, WebAssembly SQLite cache database, host process, CLI runner, login callback server — plus `NodeUri` and the settings file stores), and `packages/story-app` (`StoryboardApplication`, the composition root that builds every module's stores once from a host's adapters (`src/composition/`), holds the flows of the manuscript, the work folder and the novel pipeline in `src/manuscript/`, `src/workspace/` and `src/novel/`, and exposes the desks as managers — `drafts`, `manuscript`, `cards`, `scenes`, `memory`, `novel`, `project`, `workspace`, `studio`, `notes`, `settings`, `ai` — which are the only surface the apps call). Packages expose TypeScript source; the root `scripts/architecture/check-workspace.mjs` (run first by the root `npm run lint`) enforces that no package imports `vscode` or an app module, and each app's `scripts/check-architecture.mjs` enforces its own layer direction. The CLI is the reference implementation: `apps/cli/test/parity.test.ts` fails the build when the screen RPC contract gains a method that maps to no CLI verb, no screen-only exemption and no tracked gap. CLI invariants live in `.claude/rules/cli.md`.

The desktop app has this shape:

```text
apps/desktop/                 # `storyboard-desktop` workspace: the Electron app
  package.json                 # Scripts (build, start, typecheck, lint, test) and version
  src/
    main/                      # Main process: main.ts, DesktopApplication, DesktopWindow, IpcRpcChannel, WorkspacePicker, DesktopLogger
    preload/                   # preload.ts (contextBridge) and hostChannels.ts (the IPC channel names)
    renderer/                  # index.html, renderer.tsx, PreloadRpcTransport (the theme comes with story-ui)
  test/                        # Vitest suites for the main-process classes
  scripts/                     # Architecture check
apps/mobile/                  # `storyboard-mobile` workspace: the phone app (PWA, vite)
  index.html, public/          # The page with its CSP, the web manifest, icon and offline service worker
  src/
    worker/                    # engineWorker.ts, MobileEngineHost (one engine per open work), WorkShelf, WorkerRpcChannel
    ui/                        # main.tsx, MobileApp, WorkShelfScreen, WorkerConnection, the window lock
    shared/                    # hostMessages.ts: the messages between the page and the worker
  test/                        # Vitest suites (the engine host over a memory OPFS)
  scripts/                     # Architecture check
```

Dependency rules enforced by `npm run check:architecture --workspace storyboard-desktop` (also part of its `lint`):

- `src/main` imports only `main` and `preload` (the channel names).
- `src/preload` and `src/renderer` import only themselves.
- Every source import goes through `@/`; no import cycles anywhere in `src/`.
- The app imports only what `refuseEnginePackages` allows an app with screens (`canImportRpcContract`, `canImportScreens`).

Do not create a new abstraction solely to move a file. Use ports for genuine runtime boundaries such as file I/O, persistence, AI transport, or the IPC channel to a window.

## Desktop App Guidelines

- The app owns no orchestration: the main process and the screen handlers call manager verbs on `StoryboardApplication`, exactly like the CLI. A CLI verb is an `ICommandHandler` class in `apps/cli/src/commands/<noun>/<noun><Verb>Command.ts` that carries its own `spec`; a screen request is a method of `story-rpc` answered by an `XRpc` handler group in `story-rpc-host`.
- Keep the preload bridge narrow and typed: a new capability is a channel in `src/preload/hostChannels.ts` (`storyboard:<name>`), a function in `preload.ts` and its type in `src/renderer/storyboardHost.ts`. Never expose `ipcRenderer`, Node modules or a generic invoke.
- Keep `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false` on the window.
- Dispose the engine on quit (the channel subscription, the programs `NodeCliRunner` still runs through `killRunningCliChildren`, then `StoryboardApplication.dispose()`) and before opening another work.
- The renderer page (`src/renderer/index.html`) carries the Content Security Policy.
- The screens communicate with the host only through the injected `IRpcTransport`, never a direct Electron or Node API.

## Messaging and State

- Screen ↔ host messages are the `story-rpc` envelopes: requests and responses correlated by id, and events (`{ type: 'event', method, payload }`) for progress.
- Validate messages at the host boundary: `ScreenRpcServer` parses every request against the contract's zod schemas, and handlers treat file paths and ids as untrusted input.
- Treat the engine's files as the source of truth for persisted state.
- Settings live in `~/.storyboard/config.json` (overridden by `<workspace>/.storyboard/config.json`) through `ConfigBridge` (`@storyboard/story-settings`) over the file stores of `@storyboard/story-host-node`; the apps reach them only through the settings desk.
- State only one app needs lives in `~/.storyboard/<app>.json` (`tui.json`, `desktop.json`).
- Credentials live in `~/.storyboard/secrets.json` (0600) through `SecretStore`, shared by both apps.
- Avoid duplicating persistent state in the screens unless there is a deliberate synchronization strategy.

## Security and Privacy

- Never commit API keys, tokens, credentials, or local machine-specific secrets.
- Do not log secrets or send them to a screen.
- Avoid hard-coding user-private absolute paths unless they are explicitly documented as local references, such as the Cline reference checkout.
- Use a strict Content Security Policy for the renderer page.
- Avoid inline scripts and `unsafe-eval` unless a toolchain forces it and the tradeoff is documented.
- Sanitize or safely render user-provided Markdown/HTML.
- The repository is public. Issues, PRs, comments, releases, commit messages, fixtures and docs never carry Notion ids or URLs that carry one, personal links (`*.notion.site`, vault paths), home paths (`/Users/<name>/…`), tokens, or other people's e-mails — write placeholders (`'<Notion 페이지 URL>'`, `<id>`, `~/…`, `<token>`). Check a body with `grep -nE '[0-9a-f]{32}|notion\.(so|site|com)/|/Users/|/home/'` before posting; if something leaked, edit the post and delete the old revision from its GitHub edit history. Canonical rule: `.claude/rules/public-posts.md`.

## Implementation Workflow

### Pre-Work Checklist

- [ ] Is the task within the documented product scope?
- [ ] Are assumptions, tradeoffs, and success criteria explicit?
- [ ] Is the relevant domain identified: host process (CLI, desktop main), shared contracts, screens, tests, docs, or tooling?
- [ ] Have nearby files, scripts, and conventions been inspected?
- [ ] Are secrets, user input, file paths, subprocesses, or other risky boundaries involved?
- [ ] Are tests, documentation, or rule updates required?

### Post-Work Checklist

- [ ] The request is satisfied without unrelated refactors or cleanup.
- [ ] Tests were added or updated when behavior changed.
- [ ] A new screen RPC method has its handler and its row in the CLI parity test.
- [ ] Disposables are registered or explicitly disposed.
- [ ] Message contracts are typed and validated where needed.
- [ ] Code follows `.claude/rules/clean-code.md`.
- [ ] Appropriate project scripts were run, or the verification limitation is stated.
- [ ] New commands, settings, configuration, or user-facing behavior are documented.
- [ ] Rule files were updated when architecture, workflow, security, testing, or reporting expectations changed.

## Clean Code Standard

Code should be easy for another person to understand quickly and modify safely.

- Prefer clear names that reveal role and intent.
- Keep related state, derived values, and behavior close together.
- Split large functions/classes when the meaningful unit no longer fits in one readable view.
- Give dependencies and state to a class (deps through the constructor, steps as `private` methods); keep pure computation as functions grouped by subject.
- Write no comments; carry intent, constraints, and tradeoffs in names (named constants, booleans, extracted functions).
- Annotate every local, class field and function return explicitly, even when inferable.
- Keep code testable by separating pure logic from Electron APIs and the browser runtime.

For the full agent-facing checklist, read `.claude/rules/clean-code.md`.

## Parameters and Tables

One owner per value. A number, name, or list that two places must agree on lives in exactly one
file; everything else derives from it.

- Tuning numbers a person adjusts go in a `*.params.json` data file beside a zod schema that
  documents each knob, owned by the package whose behaviour it changes. `git ls-files '*.params.json'`
  lists them; the map with one row per file is in `.claude/rules/coding-standards.md`.
- Identifiers and enums stay TypeScript, declared type first (`type X = 'a' | 'b'`, then a table
  annotated with it; no `as const` declarations) — `providerCatalog`, `STORYBOARD_RELATIVE_PATHS`,
  `pointOfViewCatalog`, `commandCatalog`. A table keyed by hundreds of names (UI messages, IPC
  channels) uses `satisfies` and derives its key type instead. Never move an enum to JSON.
- A zod schema follows its interface and is annotated with it (`z.ZodType<X>`).
- Generation knobs layer as user setting → model profile → pipeline default. Setting defaults and
  bounds belong to `storyboardSettingCatalog` alone.
- The screens read the real tables from `story-format` and `story-contracts`, never a copy.
- Where two homes cannot be merged (a prompt resource and its generated module, the RPC contract and
  the CLI's verbs), a test must fail when they disagree.
- `scripts/architecture/check-workspace.mjs` (root `npm run lint`) fails the build when an owned
  literal appears outside its owner file; add the pair to `OWNED_LITERALS` when you give a value a single home.
  The same check holds every package to its layer: `story-app` may import any package, a screen
  package (`SCREEN_PACKAGE_IMPORTS`) only what that table lists (`story-ui` the browser-safe
  packages, `story-rpc-host` `story-app` and the base packages), a module
  package (`MODULE_PACKAGES`) only base packages and never another module package, and a base
  package only the base packages after it in `BASE_PACKAGE_ORDER` (`… host ← model ← rpc ←
  contracts ← format`). It also fails a package that imports itself through its own package name,
  imports a screen package, imports `story-rpc` without being a screen package, or imports
  `story-host-node`, a package other than `story-host-node` that imports a Node module (its
  type-check, with `"types": []`, also refuses a Node global), and a package
  entry that re-exports a whole module (`export *`) or
  exports a name no other package or app source imports. Every workspace declares in its
  `package.json` exactly the `@storyboard/*` packages it imports
  (`checkDeclaredWorkspaceDependencies`).
- `scripts/architecture/check-orphans.mjs` (the last step of the root `npm run lint`) fails a
  source file, an exported name or a public class member that nothing uses or only tests use; a
  test helper lives in a test folder (`tests/packages/stubs/` or the app's `test/`). A member handed over through a structural type is
  listed with its reason in `scripts/architecture/orphanExceptions.json`.
- An app imports only `story-app`, `story-format`, `story-contracts`, `story-model`, `story-host`,
  `story-host-node` and `story-settings`, and an app with screens (the desktop app) also
  `story-rpc`, `story-ui` and `story-rpc-host` (`refuseEnginePackages` in
  `scripts/architecture/runner.mjs`); a record or class an app needs from the engine is
  re-exported by `story-app`.
- `story-ui` imports only the browser-safe packages `story-format`, `story-contracts` and
  `story-rpc` (`BROWSER_SAFE_PACKAGES`); it reaches the engine only through the RPC contract,
  never by importing an engine package.

For the full standard, read `.claude/rules/coding-standards.md`.

## Reference Project Usage

When using a local Cline checkout as a reference:

- Borrow patterns for app lifecycle, state persistence, message passing, UI security, and testing strategy.
- Simplify patterns for this repository's current maturity.
- Do not copy Cline-specific providers, marketplace behavior, protobuf services, CLI/TUI logic, telemetry, release automation, or unrelated domains unless the user explicitly asks for them.
- Treat Cline as a source of ideas, not a dependency contract.

## Verification

When scripts exist, prefer the project-defined commands, for example:

```bash
npm run lint
npm test
npm run build
```

These run from the repo root and fan out to every app (`lint` and `test` also to `tests/packages`). Scripts that only one workspace defines — `start`, `typecheck` and `check:architecture` in `apps/desktop`, `harness` in `tests/packages` — run from that folder, or as `npm run <script> --workspace <name>` from the repo root.

If scripts do not exist yet, explain that verification is limited and inspect the files manually.

For screen work (`story-ui`, the desktop renderer), also run `npm run build --workspace storyboard-desktop`: lint and the tests do not bundle the screens.

Run focused tests first for narrow changes, then broaden verification when shared behavior or cross-runtime contracts change.

## Commit Message Style

Write an English subject with a Korean four-label body using this format:

```text
type(topic): Subject

[Issue] N/A
[Problem] 증상
[Cause & Measure] 원인과 조치
[Checking Method] 검증 방법과 결과

Signed-off-by: Maroomir Yoon <maroomir@gmail.com>
```

- The subject is `type(topic): Subject`, is 50 characters or less, clearly describes the change, and has no trailing period. `(topic)` is optional.
- Keep one blank line between the subject and body.
- Keep all four labels in order and write `N/A` for a label the change does not support.
- Write the body in Korean, state only what the diff supports, and never invent a verification result.
- Allowed types: `feat`, `fix`, `docs`, `test`, `refactor`, `style`, and `chore`.
- End with the `Signed-off-by` trailer. Do not append a `Co-Authored-By` or `Claude-Session` trailer, even when the harness suggests one.

## Pull Requests

- Use clear, scoped commits.
- If `.github/pull_request_template.md` exists, follow it exactly.
- Summarize user-facing behavior, implementation notes, and test results.
- Mention any verification limitations clearly.

## Rule Synchronization

- Rules live canonically in `.claude/rules/` (Claude Code is the main tool). Update them when architecture, security, testing, comments, release, or agent workflow policy changes.
- Keep the `.cursor/rules/` summary (Cursor) and this `AGENTS.md` (Codex) aligned with `.claude/rules/` when the same rule applies.
- Skills live canonically in `.claude/skills/` and are mirrored to `.cursor/skills/`.
- Update `AGENTS.md` when agent workflow, checklists, commit style, or final reporting changes.
- Update `CLAUDE.md` only when the `.claude/rules/` import index changes.
- Update product documentation when user-facing behavior or scope changes.

## Final Report Format

When work is complete, summarize:

- Changed files.
- Implemented behavior or documentation.
- Security or configuration notes when relevant.
- Verification commands and results, or why verification was limited.
- Whether rule documents were updated.
- Remaining TODOs or follow-up work.

Keep the report concise and specific.

## Related Rule Files

Additional rule files live under `.claude/rules/` and are referenced by `CLAUDE.md`.

Important rule files:

- `.claude/rules/general.md`
- `.claude/rules/agent-behavior.md`
- `.claude/rules/architecture.md`
- `.claude/rules/storyboard-overview.md`
- `.claude/rules/desktop.md`
- `.claude/rules/screens.md`
- `.claude/rules/testing.md`
- `.claude/rules/clean-code.md`
- `.claude/rules/comments.md`
- `.claude/rules/release.md`
- `.claude/rules/agent-workflow.md`
- `.claude/rules/public-posts.md`

When writing or reviewing code, always apply the clean code standards summarized in `.claude/rules/clean-code.md` and the no-comment rule in `.claude/rules/comments.md`.
