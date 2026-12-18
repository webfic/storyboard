# Storyboard Overview

`storyboard` — a CLI, a desktop app and a phone app over one engine — is intended to become a one-click long-form novel generation tool: it should plan, draft, review, revise, and assemble a full manuscript from project-level creative constraints.

The current implementation is still smaller than that target. Treat `scene/NNN-slug.card/ → draft/NNN-slug.md`, cards with their fact statements, and draft checks as the first working slice of a larger autonomous fiction pipeline rather than the final product boundary.

The repository is an npm-workspaces monorepo (`workspaces: ["apps/*", "packages/*", "tests/*"]`) with a single root `package-lock.json` and **one version for the whole repo**, held in the root manifest and mirrored into the apps by `npm run version:sync`.

The apps share the module packages (`packages/story-*`, one per domain, each fronted by a desk) and know nothing about each other. Only the host adapters differ: file system, workspace locator, logger, secrets, configuration, the cache database host, the host process, usage sink, and the capabilities some providers need when the host has them (`ICliRunner`, `ILoginCallbackServer`). `packages/story-app` takes those adapters and builds every module's desk once (`StoryboardApplication`), so no app assembles a use case itself. Only `story-host-node` uses Node: every other package imports no Node module and uses no Node global, so the engine needs nothing from Node that a host does not hand in — the phone app runs it in a browser's web worker over `story-host-web`.

## Monorepo Layout

| Workspace | Name | Role |
|---|---|---|
| `apps/desktop` | `storyboard-desktop` | The desktop app (Electron): its main process builds `StoryboardApplication` from the Node host adapters and answers the screens through `story-rpc-host`, and its window draws `story-ui` (`.claude/rules/desktop.md`). Not packaged; its version is mirrored from the root manifest. |
| `apps/mobile` | `storyboard-mobile` | The phone app (a PWA, vite): its web worker builds `StoryboardApplication` per open work from the browser host adapters (`story-host-web`) and answers the screens through `story-rpc-host`, and its page draws `story-ui` with a work shelf around it (`.claude/rules/mobile.md`). Not released yet; its version is mirrored from the root manifest. |
| `apps/cli` | `@storyboard/cli` | Command line app (`storyboard`). The headline product and reference implementation; other AI agents drive Storyboard through it. |
| `tests/packages` | `@storyboard/package-tests` | The tests of the shared packages, which have no runner of their own: `unit/**/*.spec.ts(x)` (folders named after the layers they came from, plus `story-ui` under jsdom and `story-rpc-host`), the stubs they share (`stubs/`) and the generation harness (`harness/**/*.harness.ts`, run with `npm run harness --workspace @storyboard/package-tests`). Root `npm test` and `npm run lint` run it. |
| `packages/story-novel` | `@storyboard/story-novel` | The novel module's data: the novel run record and the review stores and their ports (`stores/`, `ports/`). Its flow — the novel pipeline and its run, the stages and the stage port `INovelStage`, the stage catalog and its plan override, the pipeline contract and the manager `NovelManager` (`StoryboardApplication.novel`, which builds the pipeline in its constructor) — lives in `story-app/src/novel/`. |
| `packages/story-workspace` | `@storyboard/story-workspace` | The workspace module's data: the run lock (`stores/`) and the `AGENTS.md` guide text (`rules/`). Its flow — creating and repairing a work, the bundle audit, `RunGate`, the port `IResourceOverrideLoader` for the author resources a work loads before a verb runs, and the manager `WorkspaceManager` (`StoryboardApplication.workspace`) — lives in `story-app/src/workspace/`; `story-app` builds the run locks once and hands them to the novel desk and the gate. |
| `packages/story-studio` | `@storyboard/story-studio` | The studio module's data: the studio session and follow-up stores (`stores/`). Its flow — the studio chat, edit and create (create reads the card kind from the description when none is given), proposal application, the card audit, the studio context reader and the manager `StudioManager` (`StoryboardApplication.studio`) — lives in `story-app/src/studio/`. |
| `packages/story-interviews` | `@storyboard/story-interviews` | The interview module's parts and data: the character, background and narrator question strategies (`strategies/`), pure interview rules and the option rules (`rules/`), the interview store (`stores/`). Its flow — the session protocol, the coverage and the manager `InterviewManager` (`StoryboardApplication.interviews`) — lives in `story-app/src/interviews/`. |
| `packages/story-notes` | `@storyboard/story-notes` | The notes module's parts and data: reading Obsidian and Notion notes and the note source port (`stores/`, `ports/noteSource.ts`), the absorb store, the note rules (`rules/`). `story-app`'s `buildNoteStores` builds the absorb store the interviews also read. Its flow — collecting, planning, applying and exporting an absorb, the synopsis candidates and the manager `NoteManager` (`StoryboardApplication.notes`) — lives in `story-app/src/notes/`. |
| `packages/story-drafts` | `@storyboard/story-drafts` | The draft module's parts and data: the scene pipeline's stages and their parts (`pipeline/`, with `pipelineDefaults.params.json`; its own `scripts/check-architecture.mjs` keeps `pipeline/` importing only itself), the draft generation contract the checkpoint store reads (`ports/draftGenerationContract.ts`), the draft and batch stores, scene narration, run checkpoints, revision plans and draft history with its revision files under `.storyboard/cache/revisions/` (`stores/`). `story-app`'s `buildDraftStores` builds the stores other modules take (the memory desk's draft reader and scene-break format, the scene desk's revision-plan follower, the studio's revision plans and history). Its flow — generating, revising, checking and editing a draft, the scene generation runner and its stage order (`sceneStageCatalog`), and the manager `DraftManager` (`StoryboardApplication.drafts`, which hands `draftGenerator` and `draftReviser` to the novel pipeline) — lives in `story-app/src/drafts/`. |
| `packages/story-app` | `@storyboard/story-app` | The shared composition root: `StoryboardApplication` takes a host's adapters (`fileSystem`, `workspaceLocator`, `logger`, `secretStore`, `configBridge`, `sqlDatabaseHost` and `hostProcess`, and the optional `cliRunner`, `loginCallbackServer` and `usageObserver`; a provider that needs a capability the host did not hand in is refused as not enabled), builds the cache, the settings desk and the AI gateway, then every module's stores once (`composition/`: `buildCardStores`, `buildSceneStores`, `buildPlanningStores`, `buildMemoryStores`, `buildDraftStores`, `buildNoteStores`), and the desks after. It also holds the flow of every domain — its use cases and its manager, one folder per domain (`cards/`, `scenes/`, `planning/`, `memory/` — with the scene context reader and the input fingerprints —, `drafts/` — with the scene list reader, the scene generation runner and its stage order —, `studio/`, `interviews/`, `notes/`, `novel/`, `workspace/`, `settings/`, `ai/` — the AI desk the apps call —, and `manuscript/`, whose package is gone: assembling, exporting and reviewing the manuscript over the manuscript assembly reader, which also implements the memory module's chapter-body port); each manager builds its own use cases in its constructor — and the author resource loader (`resourceOverrides.ts`), the parameter registry and the workspace status that reads several desks. It exposes one manager per domain — `drafts`, `manuscript`, `cards`, `scenes`, `memory`, `novel`, `project`, `workspace`, `studio`, `notes`, `settings`, `ai` — and the apps speak only to those; `ConfigBridge` and `SecretStore` are known only to the apps' composition roots (`createCliContainer`, `DesktopApplication`) and to the settings desk. |
| `packages/story-model` | `@storyboard/story-model` | What the engine's packages agree on beyond the shared vocabulary, with no I/O: pure policies and file records (`domain/`, with the use case contract `IUseCase`, `runUseCase` and `failedResult` in `domain/useCase.ts`, and the content hash `Sha256`/`sha256Hex` in `domain/contentHash.ts`, a SHA-256 in plain TypeScript that gives the digests `node:crypto` gives, with which the cache records hash), project path rules (`paths/`) and the storage contracts one module implements and another reads (`ports/`: `ISceneRepository`, `ICardRepository`, `IProjectRepository`, the memory stores and the rest, with the records they hand over). It imports no Node module, yet the screens never import it: they reach the engine only through `story-rpc`. |
| `packages/story-rpc` | `@storyboard/story-rpc` | The contract between the screens and the host that answers them: the RPC method table (`registry.ts`, a zod schema per request and response payload), the envelope (`envelope.ts`) and the request and response shapes, flat in `src/`. Browser-safe; only the screen packages and the desktop app import it. |
| `packages/story-ui` | `@storyboard/story-ui` | The screens (React and tailwind; studio, cards, scenes, settings) that an app with screens draws: `StoryboardScreens` draws them over the transport port `IRpcTransport` the app hands in, and every call goes through `callRpc` and the `story-rpc` contract (`.claude/rules/screens.md`). Browser-safe: it imports only `story-format`, `story-contracts` and `story-rpc`. Own modules through `#ui/`. |
| `packages/story-rpc-host` | `@storyboard/story-rpc-host` | Answers the screens' requests over the engine: `ScreenRpcServer` (`attach` a channel through the port `IRpcChannel`, `publish` an event) and `ScreenRpcHandlers`, which builds every handler group (`XRpc` classes: cards, scenes, AI, usage, settings, contract, studio chat, create, proposals, follow-ups, sessions, stage, pending, interviews) from `StoryboardApplication`. Imports `story-app` and the base packages. Own modules through `#rpc-host/`. |
| `packages/story-contracts` | `@storyboard/story-contracts` | The AI contracts and catalogs (`contracts/`: providers and models, settings, generation knobs and model profiles, AI response shapes, the generation trace) and the records the engine hands between modules (`records/`: the card view, the scene list, the studio chat, the novel run, `SceneStageId`, `DisposableHandle`). Browser-safe; imports only `story-format`. |
| `packages/story-format` | `@storyboard/story-format` | The element vocabulary (`element/`: the four element kinds, their statement facets and sections, the statement schema and its merge rule) and the workspace file format (`format/`: schemas, codecs, path conventions), with the shared round-trip fixtures (`test/fixtures/`). Browser-safe and at the bottom: it imports no other package. |
| `packages/story-ai` | `@storyboard/story-ai` | AI engine: provider registry and prompt catalog, the usage meter and ledger and the generation trace (`rules/`, `stores/`). `AiGateway` (built by `story-app` with the registry, usage meter and ledger and trace recorder) creates the AI service for a workspace, names a task's provider and model, and hands `registry`, `traces`, `usage` and `ledger` to the flows in `story-app`. The verbs the apps call (provider list, connection check, the screens' direct calls, the ChatGPT login) are the AI desk `AiManager` in `story-app/src/ai/` (`StoryboardApplication.ai`). |
| `packages/story-settings` | `@storyboard/story-settings` | How the shared home `~/.storyboard` is read: `ConfigBridge` over the `config.json` layers (home ← workspace `.storyboard/config.json`) and `SecretStore` over the 0600 `secrets.json` (`stores/`), the config schema (`rules/configSchema.ts`), `ConfigFileError`, `LayeredConfiguration` (how the layers merge, override and validate, reading and writing through the port `IConfigFileAccess`), and the ports the file stores implement (`StoryboardConfigurationLike`, `StoryboardSecretStorageLike`); the file stores and their watchers are `story-host-node`'s and `story-host-web`'s. Its desk `SettingsManager` (in `story-app/src/settings/`, exposed as `StoryboardApplication.settings`) holds every verb the apps call for keys, logins, providers, task models, setting values and their origin, hidden providers and change events; other modules read through its `reader` (`ConfigBridge`), and the AI desk's login flow takes the `SecretStore` from the composition root. |
| `packages/story-memory` | `@storyboard/story-memory` | The memory module's parts and data: the story-state ledger, the input record, chapter summaries and their ledger, persona, background and dialogue memory, and the scene cache (`stores/`, `rules/`). It reads the project contract (`IProjectRepository`), the chapter outline (`IChapterOutlineStore`), the manuscript's chapter bodies (`IChapterSummaryRepository`), the draft scene-break joiner (`ISceneBreakFormat`) and the background fact conflicts (`IBackgroundFactConflictStore`, opened per work) through story-model's `ports/`, and the memory flow reads drafts by order through `IChapterDraftSource`; voice-sample bounds arrive as a value from the composition root. `story-app`'s `buildMemoryStores` builds the stores. Its flow — the story-state and chapter memory audits, the chapter summaries and their refresher, and the manager `MemoryManager` (`StoryboardApplication.memory`: scene context, story-state audit/seal/reseal, chapter memory audit, chapter summaries, which hands `summarizer` and `summaryRefresher` to the draft and novel flows) — lives in `story-app/src/memory/`. |
| `packages/story-planning` | `@storyboard/story-planning` | The planning module's parts and data: the project contract (`rules/projectJson.ts`, `stores/projectRepository.ts`), the outline and scene seed stores, the composition presets and chapter grouping (`rules/`), the story features read from the scenes on disk (`stores/storyFeatureRepository.ts`) and the format guard. `story-app`'s `buildPlanningStores` builds the stores the other modules take. Its flow — updating the contract, generating the outline, seeding scenes, building cards and completing scenes from the scenes on disk, and the manager `ProjectManager` (`StoryboardApplication.project`, which hands `outlineGenerator`, `sceneSeeder`, `sceneCompleter` and `storyProposals` to the novel flow) — lives in `story-app/src/planning/`. |
| `packages/story-scenes` | `@storyboard/story-scenes` | The scene module's parts and data: scene bundles and the story structure (`stores/workspaceScenes.ts`, `stores/structureRepository.ts`), the chapter plan, scene numbering, and the implementations of the card ports that read scenes (`SceneCardReferences`, `CardRecommendationRepository`) and the card fact reader. It implements the card port `ICardReferenceHolder`, and the scene flow calls story-model's `ISceneRenameFollower` for data keyed by a scene stem that must follow a rename (the revision plan). `story-app`'s `buildSceneStores` builds the stores. Its flow — creating, renaming, moving, removing a scene, its target length and beats, and the manager `SceneManager` (`StoryboardApplication.scenes`) — lives in `story-app/src/scenes/`. |
| `packages/story-cards` | `@storyboard/story-cards` | The card module's parts and data: character, background and narrator card bundles and what is stored with them (`stores/`: `WorkspaceCards`, the card memory files, the background fact conflicts in the cache database), pure rules (`rules/`), and the port it declares for the studio (`ports/`: `IStudioProposalApplier` for a pending studio proposal; what points at a card being removed is story-model's `ICardReferenceHolder`). `story-app`'s `buildCardStores` builds the stores the other modules take. Its flow — the card use cases, the pending proposals, and the manager `CardManager` (`StoryboardApplication.cards`, which hands the create use case to the studio as `creator`) — lives in `story-app/src/cards/`. |
| `packages/story-bundles` | `@storyboard/story-bundles` | The element bundle folders every kind of element shares (a base package with no desk): reading and writing a bundle (`stores/elementBundleRepository.ts`, `stores/bundleFileAccess.ts`), the element index in the cache database (`stores/elementIndexStore.ts`) and the bundle content hash (`rules/bundleContentHash.ts`). The card and scene modules both build on it. |
| `packages/story-cache` | `@storyboard/story-cache` | The workspace cache database `.storyboard/cache/storyboard.db`: its schema (`stores/cacheDatabaseSchema.ts`), opening and rebuilding it (`stores/cacheDatabase.ts`), the session store ports (`ports/workspaceStores.ts`: `IWorkspaceStores`, `ISessionStore`, …) and the session, run and journal tables (`stores/sessionStore.ts`, `stores/runStore.ts`, `stores/journalStore.ts`) with `WorkspaceStores` opening the session and run tables per work, and `WorkspaceCaches` that opens one database per workspace, built once by `story-app`. |
| `packages/story-host` | `@storyboard/story-host` | The host ports every app implements — `IFileSystem`, `IWorkspaceLocator`, `IStoryboardLogger`, `ISqlDatabaseHost`, `IUsageSink`, `IHostProcess` (host name, pid, whether a pid still runs, a tick repeated in the background; the run lock and `RunGate` use it) — and the capabilities some providers need, which a host hands in only when it has them (`ICliRunner`, `ILoginCallbackServer`) (`ports/`), with `WorkspaceFiles`, which reads every file under a folder through `IFileSystem` (`workspaceFiles.ts`), and `SingleWorkspaceLocator`, the one-work locator every host shares (`singleWorkspaceLocator.ts`). |
| `packages/story-host-node` | `@storyboard/story-host-node` | Node implementations of the `story-host` ports, shared by every app that runs on Node, and the only package that uses Node; no package imports it, the apps and the tests hand its adapters to the engine: `NodeFileSystem` (temp-file-then-rename writes), `NodeSqlDatabaseHost` (the cache database `.storyboard/cache/storyboard.db` through the WebAssembly SQLite `node-sqlite3-wasm`, loaded on first open so neither bundle needs a native module), `NodeHostProcess`, `NodeCliRunner` with `killRunningCliChildren` (the desktop app calls it on quit), `NodeLoginCallbackServer` and `NodeUri`, and the settings file stores `ConfigBridge` and `SecretStore` read through: `createFileConfiguration` (`LayeredConfiguration` over `NodeConfigFileAccess`), `createFileSecretStorage`, `createEnvironmentSecretStorage`, the file watcher and `resolveStoryboardHomePaths`/`resolveWorkspaceConfigFile`. |
| `packages/story-host-web` | `@storyboard/story-host-web` | Browser implementations of the `story-host` ports for an app that runs the engine in a web worker (the phone app); no package imports it: `WebUri` (posix paths under one root), `OpfsFileSystem` (the origin private file system, written through the worker's synchronous access handles; the handles it needs are the structural `OpfsDirectoryHandle`), `PreloadedConfigFileAccess` (the config files read at start for `LayeredConfiguration`, writes sent back in order), `FileSystemSecretStorage` (`secrets.json` in that file system), `WebHostProcess` and `SqliteWasmDatabaseHost` (the cache database through `@sqlite.org/sqlite-wasm` on its OPFS pool). It uses browser APIs and no Node. |

Packages expose TypeScript **source** (no build step); each app resolves them through its own
tsconfig `paths`, esbuild `alias`, and vitest `alias` — three places, all of which must agree
(`tests/packages` resolves them the same way, through its tsconfig `paths` and vitest `alias`).
The root `scripts/architecture/check-workspace.mjs` (run first by the root `npm run lint`) enforces
that no package imports `vscode` or an app module.

Both apps write through the same codecs, so a card the desktop app writes and one the terminal
writes serialize to identical bytes — the shared fixtures in
`packages/story-format/test/fixtures/` are the round-trip guard for that claim.

## Current Architecture

```mermaid
graph TB
    subgraph Modules[module packages: parts and data, side by side, never importing each other]
        Novel[story-novel: the novel run record and reviews]
        Workspace[story-workspace: run locks, the agent guide]
        Upper[story-studio, story-interviews, story-notes]
        Drafts[story-drafts: the scene pipeline's stages, draft stores]
        Lower[story-memory, story-planning, story-scenes, story-cards]
    end

    Host[packages/story-host: IFileSystem, IWorkspaceLocator, IUsageSink, IStoryboardLogger, ISqlDatabaseHost, IHostProcess, ICliRunner, ILoginCallbackServer, IUseCase]
    Cache[packages/story-cache: the cache database]
    Bundles[packages/story-bundles: element bundle folders]
    Ai[packages/story-ai: providers, prompts]
    Settings[packages/story-settings: config and secrets]

    subgraph Vocabulary[shared vocabulary]
        Model[story-model: policies, path rules, storage contracts]
        Rpc[story-rpc: the screen RPC contract]
        Contracts[story-contracts: AI contracts, catalogs, records]
        Format[story-format: element vocabulary, schemas, codecs]
    end

    subgraph Screens[screen packages]
        Ui[story-ui: the screens, over an injected transport]
        RpcHost[story-rpc-host: answers the screens through story-app]
    end

    subgraph Apps[Host apps]
        DesktopApp[apps/desktop: Electron main, preload, renderer; Node adapters]
        CliApp[apps/cli: verbs, Node adapters]
    end

    StoryApp[packages/story-app: StoryboardApplication builds every desk once; every domain's flow, the scene runner and its stage order]

    DesktopApp --> StoryApp
    CliApp --> StoryApp
    StoryApp --> Modules
    DesktopApp --> Screens
    RpcHost --> StoryApp
    Ui --> Rpc
    RpcHost --> Rpc
    DesktopApp -.implements.-> Host
    CliApp -.implements.-> Host
    Modules --> Ai
    Modules --> Cache
    Ai --> Settings
    Modules --> Bundles
    Bundles --> Cache
    Cache --> Host
    Modules --> Model
    Ai --> Model
    Model --> Contracts
    Rpc --> Contracts
    Contracts --> Format
```

The packages sit in four layers. `story-app` is on top and may import any package. Beside it sit
the screen packages (`SCREEN_PACKAGE_IMPORTS`): `story-ui` imports only the browser-safe
vocabulary, `story-rpc-host` imports `story-app` and the base packages, and no package imports
either of them — only an app with screens does. The module
packages — `story-cards`, `story-scenes`, `story-planning`, `story-memory`, `story-drafts`,
`story-notes`, `story-interviews`, `story-studio`, `story-workspace`, `story-novel` — sit side by
side and import only base packages, never each other. The base packages are ordered, top first:
`story-ai`, `story-host-node`, `story-host-web`, `story-settings`, `story-bundles`, `story-cache`,
`story-host`, `story-model`, `story-rpc`, `story-contracts`, `story-format`, and each imports only
the ones after it (`BASE_PACKAGE_ORDER`). The two host packages sit above `story-settings` because
they implement the settings file stores, and no package imports them (`HOST_PACKAGES`): only the
apps and the tests hand their adapters to the engine. `story-host-node` is the only package that
uses Node. The last four are the shared vocabulary, split by who reads it: the
screens read the three browser-safe ones (`story-format`, `story-contracts`, `story-rpc`), only
the screen packages and the desktop app read `story-rpc`, and the screens never read `story-model`. Where one
module needs what another module owns, it takes a contract from `story-model`'s `ports/` through
its constructor and `story-app` hands it the other module's implementation.

What each check actually enforces, so a green run is not read as more than it is:

- `scripts/architecture/check-workspace.mjs` (repo root, the first step of the root `npm run lint`)
  — every shared package stays free of `vscode` (including inline `import('vscode')` types), of app
  imports (`@/`) and of another package's `#` internal prefix; no package imports its
  own entry file (its package.json `exports`) or a folder `index` through its prefix, since those
  re-export whole layers (an entry file or barrel gathering barrels, and an import with no bindings,
  are exempt); every package addresses its own modules through its prefix, never by a relative
  path; every package belongs to a layer and imports only by the
  layer rule above — `story-app` anything, a screen package only what `SCREEN_PACKAGE_IMPORTS`
  lists for it, a module package (`MODULE_PACKAGES`: the ten domain
  packages, the thin data packages `story-novel` and `story-workspace` included) only base
  packages and never another module package, a base package only the base packages after it in
  `BASE_PACKAGE_ORDER`, no package a screen package, no package but a screen package
  `story-rpc`, and no package a host package (`HOST_PACKAGES`: `story-host-node`, `story-host-web`); every shared package but
  `story-host-node` (`BROWSER_PACKAGES`) imports no `node:` or Node built-in module, since it also
  runs where there is no Node; an owned literal
  (`OWNED_LITERALS`) appears only in its owner file across
  every app and package; no package imports itself through its own package name; and every
  package entry names what it exports (no `export *`) and exports only names another package or
  an app source (the generation harness counting as one) imports (`checkEntryExportsAreUsed`);
  and every workspace declares in its
  `package.json` exactly the `@storyboard/*` packages it imports, an app counting its tests and
  scripts and `tests/packages` its tests, stubs and harness (`checkDeclaredWorkspaceDependencies`).
- Each shared package's type-check (part of its `lint`) — every package but `story-host-node`
  compiles with no Node types (`"types": []`, `"lib"` ES2022 and DOM), so a Node global (`Buffer`,
  `process`, `NodeJS.*`) fails it; what it uses instead are the web-standard APIs Node also has
  (`crypto.randomUUID()`, `TextEncoder`, `DecompressionStream`, `fetch`).
- `scripts/architecture/check-orphans.mjs` (the last step of the root `npm run lint`, set up in
  `scripts/architecture/orphans.config.json`) — follows the imports, name by name through the
  package entries, from the apps' entry points (the CLI's `index.ts`, the desktop app's main,
  preload and renderer), the harness (a user like an app) and the tests, and fails on a source
  file, an exported name or a public class member that nothing uses or that only the tests use. A
  test helper therefore lives in a test folder (`tests/packages/stubs/` or the app's `test/`).
  Kept by rule: any `dispose`, the fields of an error class and a member that implements a library
  interface. A member TypeScript's reference search cannot see
  (handed over through a structural type, without `implements`) is listed with its reason in
  `scripts/architecture/orphanExceptions.json`, and an exception that matches nothing fails too.
- `apps/desktop/scripts/check-architecture.mjs` — `src/main` may import only `main` and
  `preload`, `src/preload` and `src/renderer` only themselves; every source import goes through
  `@/`; no import cycles.
- `apps/mobile/scripts/check-architecture.mjs` — `src/ui` (the page) and `src/worker` (the engine)
  import only themselves and `src/shared` (the messages they exchange), `src/shared` only itself;
  every source import goes through `@/`; no import cycles.
- `tests/packages/scripts/check-architecture.mjs` — the generation harness
  (`tests/packages/harness`) drives the engine through `StoryboardApplication` like an app, so it
  imports only what an app with screens may (`refuseEnginePackages` with `canImportScreens`); the
  package tests' `lint` also type-checks it with `tsconfig.harness.json`.
- `apps/cli` enforces its own ordered layer direction and rejects cycles, and additionally fails
  if it imports the pipeline assembly symbols from `story-drafts` or `story-app`
  (`refusePipelineAssembly` in `scripts/architecture/runner.mjs`), which would be a second copy of
  the generation loop. Every
  app fails when it imports a package other than `story-app`, `story-format`, `story-contracts`,
  `story-model`, `story-host`, `story-host-node`, `story-host-web` and `story-settings` (`refuseEnginePackages`,
  `APP_IMPORTABLE_PACKAGES` in `runner.mjs`), and the CLI also when it imports `story-rpc` or a
  screen package, which only an app with screens may (`canImportRpcContract`,
  `canImportScreens`); a record or class an app needs from the engine is re-exported by
  `story-app`.
- The shared vocabulary checks its own folder direction, each with no cycles: `story-format`
  (`element` only itself, `format` only `format`/`element`), `story-contracts` (`contracts` only
  itself, `records` only `records`/`contracts`) and `story-model` (`domain` only itself, `paths`
  only `paths`/`domain`, `ports` only what is before it). `story-rpc` is one flat folder and has
  no check of its own.
- `packages/story-drafts` — `pipeline` may import only itself (and other packages), every own
  import goes through `#drafts/`; plus no cycles (`packages/story-drafts/scripts/check-architecture.mjs`).
- The other module packages have no layer check of their own: their role folders (`ports/`,
  `stores/`, `strategies/`, `rules/`) are a convention, not an enforced direction. Neither do the
  screen packages: `story-ui`'s `components/` and `lib/` and `story-rpc-host`'s flat `src/` are
  held only by the workspace check above.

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

- **Host process** (the CLI; the desktop app's main process): the engine, persistence, file system access, external API access, long-running work.
- **Screens** (`story-ui`, drawn in the desktop app's renderer): rendering, user interactions, local UI state.
- **Shared types**: the screen RPC contract (`story-rpc`), settings/state interfaces, domain records.

## State Strategy

- Settings live in `~/.storyboard/config.json` (all workspaces) and `<workspace>/.storyboard/config.json` (one workspace), read and written through `ConfigBridge` (`@storyboard/story-settings`) over the file store `createFileConfiguration` (`@storyboard/story-host-node`); the apps' commands and screens reach them only through the `SettingsManager` desk.
- Credentials live in `~/.storyboard/secrets.json` (0600) through `SecretStore` over `createFileSecretStorage` (`story-host-node`), shared by the CLI and the desktop app.
- The phone app keeps the same files in its origin private file system: `/home/.storyboard/config.json` and `secrets.json`, and each work under `/works/<folder>/` (`.claude/rules/mobile.md`).
- State only one app needs lives in `~/.storyboard/<app>.json` (`tui.json`, `desktop.json`).
- Avoid duplicating persistent state in the screens; the engine's files are the source of truth.

## Communication Strategy

- Use the typed RPC contract (`story-rpc`) for screen ↔ host communication.
- Validate message shape at boundaries when messages carry user input or external data.
- Keep long-running work in the host process and report progress to the screens as published events.

## Reference to Cline

Cline demonstrates a mature VSCode extension architecture with extension-host orchestration, webview communication, persistent state, and task execution patterns. For `storyboard`, borrow the ideas that fit the immediate product scope and avoid unnecessary complexity until needed.

## Product Direction

- Prefer features that move Storyboard toward autonomous long-form generation: project contract, outline, scene seed factory, draft loop, review loop, and manuscript assembly.
- Keep every autonomous step inspectable as files or diagnostics so users can understand and rerun failed stages.
- Do not assume one giant prompt is the architecture for generating a novel. Break generation into typed, restartable stages.

## Tracked documentation

- `ARCHITECTURE.md` (repo root) for product concept, workspace layout, and file formats.
- `RELEASE.md` (repo root) for version commits, tags, and GitHub Releases.
- `docs/card-parameter-impact.md` (where each card statement reaches draft generation) and `docs/scene-quality-rubric.md` (the scene quality rubric).
- `apps/cli/GUIDE.md` for what the CLI's screens look like; its screenshots live in `apps/cli/docs/screenshots/`.
- Optional local-only `.doc/` (gitignored) for migration plans and ADRs.
