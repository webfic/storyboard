# Storyboard Extension Overview

`storyboard` is a VSCode extension intended to become a one-click long-form novel generation IDE: it should plan, draft, review, revise, and assemble a full manuscript from project-level creative constraints.

The current implementation is still smaller than that target. Treat `scene/NNN-slug.card/ → draft/NNN-slug.md`, cards with their fact statements, and draft diagnostics as the first working slice of a larger autonomous fiction pipeline rather than the final product boundary.

The repository is an npm-workspaces monorepo (`workspaces: ["apps/*", "packages/*"]`) with a single root `package-lock.json` and **one version for the whole repo**, held in the root manifest and mirrored into the apps by `npm run version:sync`.

The apps share the module packages (`packages/story-*`, one per domain, each fronted by a desk) and know nothing about each other. Only the host adapters differ: file system, workspace locator, logger, secrets, configuration, usage sink. `packages/story-app` takes those adapters and builds every module's desk once (`StoryboardApplication`), so no app assembles a use case itself.

## Monorepo Layout

| Workspace | Name | Role |
|---|---|---|
| `apps/vscode` | `storyboard-vscode` | The VSCode extension. Ships in the VSIX; its version is mirrored from the root manifest. |
| `apps/cli` | `@storyboard/cli` | Command line app (`storyboard`). The headline product and reference implementation; other AI agents drive Storyboard through it. |
| `packages/story-novel` | `@storyboard/story-novel` | The novel module: the novel pipeline and its run (`useCases/`), its contract and ports (`ports/`), the stages and the stage port `INovelStage` (`stages/`), the stage catalog and its plan override (`rules/novelStageCatalog.ts`), the run state and the review stores (`stores/`). `buildNovelModule` takes what the planning, manuscript, draft, memory and workspace desks hand out and builds the desk `NovelManager` (`StoryboardApplication.novel`). |
| `packages/story-workspace` | `@storyboard/story-workspace` | The workspace module: creating a work, the bundle audit and `RunGate` (`useCases/`), the run lock (`stores/`), the `AGENTS.md` guide text (`rules/`). It declares `IResourceOverrideLoader` (`ports/`) for the author resources a work loads before a verb runs, which `story-app` implements. `buildWorkspaceModule` builds the run locks, the gate and the desk `WorkspaceManager` (`StoryboardApplication.workspace`), which hands `runLocks` to the novel desk and `runGate` to the apps. |
| `packages/story-studio` | `@storyboard/story-studio` | The studio module: the studio chat, edit and create flows (create reads the card kind from the description when none is given), proposal application and the card audit (`useCases/`), the studio context, session and follow-up stores (`stores/`). `buildStudioStores` builds what the card desk needs first (the proposal applier); `buildStudioModule` builds the desk `StudioManager` (`StoryboardApplication.studio`), which checks the work's format through the planning desk and creates cards and scenes through their desks' `creator`. |
| `packages/story-manuscript` | `@storyboard/story-manuscript` | The manuscript module: assembling, exporting and reviewing the manuscript (`useCases/`) over the manuscript assembly store (`stores/`), which also implements the memory module's chapter-body port. `buildManuscriptStores` → `buildManuscriptModule` builds the desk `ManuscriptManager` (`StoryboardApplication.manuscript`), which hands `assembler` to the novel pipeline. |
| `packages/story-interviews` | `@storyboard/story-interviews` | The interview module: the character, background and narrator strategies, the session protocol and coverage (`useCases/`), pure interview rules and the option rules (`rules/`), the interview store (`stores/`). `buildInterviewsModule` builds the desk `InterviewManager` (`StoryboardApplication.interviews`). |
| `packages/story-notes` | `@storyboard/story-notes` | The notes module: reading Obsidian and Notion notes (`stores/`), collecting, planning, applying and exporting an absorb, and the synopsis candidates (`useCases/`). `buildNoteStores` builds the absorb store the interviews also read; `buildNotesModule` builds the desk `NoteManager` (`StoryboardApplication.notes`). |
| `packages/story-drafts` | `@storyboard/story-drafts` | The draft module: draft generation, revision, checks, edits and the editor's inline completion (`useCases/`), the scene generation pipeline (`pipeline/`, with `pipelineDefaults.params.json`; its own `scripts/check-architecture.mjs` keeps `pipeline/` importing only itself), the draft, batch and sidebar stores, scene narration, revision plans and draft history with its revision files under `.storyboard/cache/revisions/` (`stores/`). `buildDraftStores` builds the stores other modules take (the memory desk's draft reader and scene-break format, the scene desk's revision-plan follower, the studio's revision plans and history); `buildDraftsModule` builds the desk `DraftManager` (`StoryboardApplication.drafts`), which hands `draftGenerator` and `draftReviser` to the novel pipeline. |
| `packages/story-app` | `@storyboard/story-app` | The shared composition root: `StoryboardApplication` takes a host's six adapters and calls every module's build functions once, stores first and desks after. It also owns the author resource loader (`resourceOverrides.ts`), the parameter registry and the workspace status that reads several desks. It exposes one manager per domain — `drafts`, `manuscript`, `cards`, `scenes`, `memory`, `novel`, `project`, `workspace`, `studio`, `notes`, `settings`, `aiGateway` — and the apps speak only to those; `ConfigBridge` and `SecretStore` are known only to the apps' composition roots (`createCliContainer`, `PlatformModule`) and to the settings desk. |
| `packages/story-model` | `@storyboard/story-model` | Everything the other packages agree on, with no I/O: the element vocabulary (`element/`: the four element kinds, their statement facets and sections, the statement schema and its merge rule), the workspace file format (`format/`: schemas, codecs, path conventions, the shared round-trip fixtures), the AI contracts and catalogs (`contracts/`), the records the engine hands between modules (`records/`), pure policies and file records (`domain/`, with the use case contract `IUseCase`, `runUseCase` and `failedResult` in `domain/useCase.ts`) and project path rules (`paths/`), the storage contracts one module implements and another reads (`ports/`: `ISceneRepository`, `ICardRepository`, `IProjectRepository`, the memory stores and the rest, with the records they hand over), with the extension-to-webview RPC contract (`rpc/`) as the outermost layer. Its `/contracts` entry is the one browser-safe entry. |
| `packages/story-ai` | `@storyboard/story-ai` | AI engine: provider registry and prompt catalog, the usage meter and ledger and the generation trace (`rules/`, `stores/`). Its desk `AiGateway` (built by `buildAiModule` over the settings desk and the cache, exposed as `StoryboardApplication.aiGateway`) creates the AI service for a workspace, holds the verbs the apps call (provider list, connection check, the webview's direct calls, the login flow) and hands `registry`, `traces`, `usage` and `ledger` to the other modules. |
| `packages/story-settings` | `@storyboard/story-settings` | The shared home `~/.storyboard`: `config.json` layers (home ← workspace `.storyboard/config.json`), the 0600 `secrets.json`, and file watchers (`stores/`), with `ConfigBridge` and `SecretStore` over them. Its desk `SettingsManager` (built by `buildSettingsModule`, exposed as `StoryboardApplication.settings`) holds every verb the apps call for keys, logins, providers, task models, setting values and their origin, hidden providers and change events; other modules read through its `reader` (`ConfigBridge`), and the AI login flow through `secrets`. |
| `packages/story-memory` | `@storyboard/story-memory` | The memory module: the story-state ledger and its audit, scene context, input fingerprints, chapter summaries and their ledger, persona, background and dialogue memory, and the scene cache (`stores/`, `useCases/`, `rules/`). It declares `IChapterDraftSource` (drafts by order) for the module above to implement, and reads the manuscript's chapter bodies (`IChapterSummaryRepository`) and the draft scene-break joiner (`ISceneBreakFormat`) through story-model's `ports/`; voice-sample bounds arrive as a value from the composition root. `buildMemoryStores` builds the stores; `buildMemoryModule` builds the desk `MemoryManager` (`StoryboardApplication.memory`: scene context, story-state audit/seal/reseal, chapter memory audit, chapter summaries), which hands `summarizer` and `summaryRefresher` to the draft and novel modules. |
| `packages/story-planning` | `@storyboard/story-planning` | The planning module: the project contract (`rules/projectJson.ts`, `stores/projectRepository.ts`), the outline and scene seeds, the composition presets and chapter grouping (`rules/`), and building cards and completing scenes from the scenes on disk (`useCases/`, `stores/storyFeatureRepository.ts`). `buildPlanningStores` builds the stores the other modules take; `buildPlanningModule` builds the desk `ProjectManager` (`StoryboardApplication.project`), which also hands the outline, seed and scene-completion use cases to the novel desk (`outlineGenerator`, `sceneSeeder`, `sceneCompleter`, `storyProposals`). |
| `packages/story-scenes` | `@storyboard/story-scenes` | The scene module: scene bundles and the story structure (`stores/workspaceScenes.ts`, `stores/structureRepository.ts`), the chapter plan, scene numbering, scene editing (`useCases/`), and the implementations of the card ports that read scenes (`SceneCardReferences`, `CardRecommendationRepository`) and the card fact reader. It declares `ISceneRenameFollower` for data keyed by a scene stem that must follow a rename (the revision plan). `buildSceneStores` builds the stores; `buildScenesModule` builds the desk `SceneManager` (`StoryboardApplication.scenes`: `rename`, `move`, `remove`, `setTargetLength`, `editBeat`, and `creator` for the studio). |
| `packages/story-cards` | `@storyboard/story-cards` | The card module: character, background and narrator card bundles and what is stored with them (`stores/`: `WorkspaceCards`, the card memory files, the background fact conflicts in the cache database), the card use cases and the pending proposals (`useCases/`), pure rules (`rules/`), and the ports it declares for the modules above it (`ports/`: `ICardReferenceHolder` for what points at a card being removed, `IStudioProposalApplier` for a pending studio proposal). `buildCardStores` builds the stores the other modules take; `buildCardsModule`, given those stores and the ports' implementations, builds the desk `CardManager` (`StoryboardApplication.cards`), which hands the create use case to the studio as `creator`. |
| `packages/story-bundles` | `@storyboard/story-bundles` | The element bundle folders every kind of element shares (a base package with no desk): reading and writing a bundle (`stores/elementBundleRepository.ts`, `stores/bundleFileAccess.ts`), the element index in the cache database (`stores/elementIndexStore.ts`) and the bundle content hash (`rules/bundleContentHash.ts`). The card and scene modules both build on it. |
| `packages/story-cache` | `@storyboard/story-cache` | The workspace cache database `.storyboard/cache/storyboard.db`: its schema (`stores/cacheDatabaseSchema.ts`), opening and rebuilding it (`stores/cacheDatabase.ts`), the session store ports (`ports/workspaceStores.ts`: `IWorkspaceStores`, `ISessionStore`, …) and the session, run and journal tables (`stores/sessionStore.ts`, `stores/runStore.ts`, `stores/journalStore.ts`) with `WorkspaceStores` opening the session and run tables per work, and the desk `WorkspaceCaches` that opens one database per workspace, built by `buildCacheModule`. |
| `packages/story-host` | `@storyboard/story-host` | The host ports every app implements — `IFileSystem`, `IWorkspaceLocator`, `IStoryboardLogger`, `ISqlDatabaseHost`, `IUsageSink` (`ports/`) — and `WorkspaceFiles`, which reads every file under a folder through `IFileSystem` (`workspaceFiles.ts`). |
| `packages/story-host-node` | `@storyboard/story-host-node` | Node implementations of the `story-host` ports, shared by every app that runs on Node: `NodeFileSystem` (temp-file-then-rename writes), `NodeWorkspaceLocator` (one workspace, containment test) and `NodeSqlDatabaseHost` (the cache database `.storyboard/cache/storyboard.db` through the WebAssembly SQLite `node-sqlite3-wasm`, loaded on first open so neither bundle needs a native module). |

Packages expose TypeScript **source** (no build step); each app resolves them through its own
tsconfig `paths`, esbuild `alias`, and vitest `alias` — three places, all of which must agree.
The root `scripts/architecture/check-workspace.mjs` (run first by the root `npm run lint`) enforces
that no package imports `vscode` or an app module.

Both apps write through the same codecs, so a card the extension writes and one the terminal
writes serialize to identical bytes — the shared fixtures in
`packages/story-model/test/fixtures/` are the round-trip guard for that claim.

## Current Architecture

```mermaid
graph TB
    subgraph Modules[module packages, each behind a desk]
        Novel[story-novel: the novel pipeline]
        Workspace[story-workspace: creating a work, run locks]
        Upper[story-studio, story-manuscript, story-interviews, story-notes]
        Drafts[story-drafts: draft use cases, the scene generation pipeline]
        Lower[story-memory, story-planning, story-scenes, story-cards]
    end

    Host[packages/story-host: IFileSystem, IWorkspaceLocator, IUsageSink, IStoryboardLogger, ISqlDatabaseHost, IUseCase]
    Cache[packages/story-cache: the cache database]
    Bundles[packages/story-bundles: element bundle folders]
    Ai[packages/story-ai: providers, prompts]
    Settings[packages/story-settings: config and secrets]

    subgraph Model[packages/story-model]
        Domain[domain, paths: policies, file records, path rules]
        SharedContracts[shared, contracts: RPC, card and AI contracts]
        Format[format: schemas, codecs]
    end

    subgraph Apps[Host apps]
        VscodeApp[apps/vscode: presentation, webview, VSCode adapters]
        CliApp[apps/cli: verbs, Node adapters]
    end

    StoryApp[packages/story-app: StoryboardApplication builds every desk once]

    VscodeApp --> StoryApp
    CliApp --> StoryApp
    StoryApp --> Modules
    VscodeApp -.implements.-> Host
    CliApp -.implements.-> Host
    Novel --> Workspace
    Workspace --> Upper
    Upper --> Drafts
    Drafts --> Lower
    Modules --> Ai
    Modules --> Cache
    Ai --> Settings
    Modules --> Bundles
    Bundles --> Cache
    Cache --> Host
    Modules --> Model
    Ai --> Model
    Domain --> SharedContracts
    SharedContracts --> Format
```

The package order, top first, is `story-app`, `story-novel`, `story-workspace`, `story-studio`, `story-manuscript`, `story-interviews`, `story-notes`, `story-drafts`, `story-memory`, `story-planning`, `story-scenes`, `story-cards`, `story-ai`, `story-settings`, `story-bundles`, `story-cache`,
`story-host-node`, `story-host`, `story-model`; a package imports only packages after it
(`PACKAGE_ORDER`). Where a lower module needs something an upper module owns, the lower one
declares a port and `story-app` hands it the upper module's implementation.

What each check actually enforces, so a green run is not read as more than it is:

- `scripts/architecture/check-workspace.mjs` (repo root, the first step of the root `npm run lint`)
  — every shared package stays free of `vscode` (including inline `import('vscode')` types), of app
  imports (`@/`, `@webview/`) and of another package's `#` internal prefix; no package imports its
  own entry file (its package.json `exports`) or a folder `index` through its prefix, since those
  re-export whole layers (an entry file or barrel gathering barrels, and an import with no bindings,
  are exempt); every package addresses its own modules through its prefix and the webview through
  `@webview/`, never by a relative path; a package imports only the packages below it in
  `PACKAGE_ORDER` (an upward import still to remove would be listed in `UPWARD_IMPORTS_TO_REMOVE`,
  empty now); an owned literal (`OWNED_LITERALS`) appears only in its owner file across every app
  and package; and a module package's entry re-exports only the two modules at the top of its
  `src/` — the desk and the build file — while what the entries still export from a role folder is
  listed in `scripts/architecture/nonDeskExportsToRemove.json`, which fails on a new export and on a
  listed one that is gone, so it only shrinks (`story-app`, `story-host`, `story-host-node` and
  `story-model` have no desk and are not checked); a module package (`MODULE_PACKAGES`: the eleven
  domain packages, `story-novel` and `story-workspace` included until they move into `story-app`)
  imports no other module package — what it still imports from one is listed by name in
  `scripts/architecture/siblingImportsToRemove.json`, which only shrinks the same way; and no
  package imports itself through its own package name.
- `apps/vscode/scripts/check-architecture.mjs` — the extension entry may import only `vscode` and
  `@/bootstrap/*`; `infrastructure` may not import `presentation` or `bootstrap`; no import cycles.
  The inner layers left for the engine, so nothing here validates them any more.
- `apps/cli` enforces its own ordered layer direction and rejects cycles, and additionally fails
  if it imports the pipeline assembly symbols from `story-drafts`
  (`refusePipelineAssembly` in `scripts/architecture/runner.mjs`), which would be a second copy of
  the generation loop. Both
  apps fail when they construct a class of a module package (`refuseEngineConstruction`;
  `ENGINE_PACKAGES` in `runner.mjs`: `story-cache`, `story-bundles`, `story-ai`, `story-cards`, `story-scenes`,
  `story-planning`, `story-memory`, `story-drafts`, `story-notes`, `story-interviews`,
  `story-manuscript`, `story-studio`, `story-workspace` and `story-novel`).
- `packages/story-model` — its own layer direction: `element` may import only itself, `format` only
  `format`/`element`, `contracts` only `contracts`/`format`/`element`, then `records`, `domain`,
  `paths` and `ports` each only what is before them, and `rpc` — the outermost layer — only `records` and what
  is before it, while no other layer imports `rpc`; plus no cycles.
- `packages/story-drafts` — `pipeline` may import only itself (and other packages), every own
  import goes through `#drafts/`; plus no cycles (`packages/story-drafts/scripts/check-architecture.mjs`).
- The other module packages have no layer check of their own: their role folders (`useCases/`,
  `ports/`, `stores/`, `stages/`, `rules/`) are a convention, not an enforced direction.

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

- **Extension host**: VSCode activation, commands, panels/views, persistence, file system access, external API access.
- **Webview UI**: Rendering, user interactions, local UI state.
- **Shared types**: Message contracts, settings/state interfaces, domain DTOs.

## State Strategy

- Settings live in `~/.storyboard/config.json` (all workspaces) and `<workspace>/.storyboard/config.json` (one workspace), read and written through `ConfigBridge` over `@storyboard/story-settings`; the apps' commands and screens reach them only through the `SettingsManager` desk. The extension contributes no VSCode `configuration`.
- Credentials live in `~/.storyboard/secrets.json` (0600) through `SecretStore`, shared with the CLI.
- Use `context.workspaceState` only for transient editor state that no other app needs.
- Avoid duplicating persistent state in the webview; treat extension host state as the source of truth.

## Communication Strategy

- Use typed message contracts for extension ↔ webview communication.
- Validate message shape at boundaries when messages carry user input or external data.
- Keep long-running work in the extension host and report progress to the webview.

## Reference to Cline

Cline demonstrates a mature VSCode extension architecture with extension-host orchestration, webview communication, persistent state, and task execution patterns. For `storyboard`, borrow the ideas that fit the immediate product scope and avoid unnecessary complexity until needed.

## Product Direction

- Prefer features that move Storyboard toward autonomous long-form generation: project contract, outline, scene seed factory, draft loop, review loop, and manuscript assembly.
- Keep every autonomous step inspectable as files or diagnostics so users can understand and rerun failed stages.
- Do not assume one giant prompt is the architecture for generating a novel. Break generation into typed, restartable stages.

## Tracked documentation

- `ARCHITECTURE.md` (repo root) for product concept, workspace layout, and file formats.
- `RELEASE.md` (repo root) for version commits, tags, and GitHub Releases.
- `apps/vscode/EXTENSION_QA.md` for manual extension QA.
- `apps/vscode/GUIDE.md` for draft editor features.
- `apps/cli/GUIDE.md` for what the CLI's screens look like; its screenshots live in `apps/cli/docs/screenshots/`.
- Optional local-only `.doc/` (gitignored) for migration plans and ADRs.
