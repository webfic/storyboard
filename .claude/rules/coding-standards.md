# Monorepo Coding Standards

Cross-cutting standards for how the apps and the shared packages are structured, named, and
typed. The reference module is **`apps/cli`** — its rules are enforced end to end by its own
architecture check; on the package side, **`packages/story-format`** is the reference
for schema-first types and the error-class template. Generic readability and verb rules live in
`.claude/rules/clean-code.md`; this file covers only what is monorepo-specific.

## Directory and File Structure

- Apps are ordered one-way layer stacks enforced by each app's `scripts/check-architecture.mjs`.
  The CLI's single `LAYER_ORDER` line (`terminal → adapters → commands → tui`) is the model: every source file
  lives in exactly one layer, and a layer imports only itself and layers to its left.
- The engine's object graph is built once, for every app, by `StoryboardApplication` in
  `packages/story-app`. Each app keeps one thin root of its own — `createCliContainer()` (cli),
  `DesktopApplication` (desktop, in its main process) — that builds only its host adapters and hands them in. Do not construct engine use cases anywhere else — and do not
  construct ones no command or handler calls.
- A package's public contract is its entry (`index.ts`) only; deep imports into `src/` are not
  part of the contract. The entry names what it exports (no
  `export *`) and exports only what another package or an app source imports
  (`checkEntryExportsAreUsed` in `scripts/architecture/check-workspace.mjs`). Code only tests use
  does not stay in a package or an app source either: a test helper lives in a test folder
  (`tests/packages/stubs/`, or the app's `test/`)
  (`scripts/architecture/check-orphans.mjs` fails a file, a name or a class member that nothing
  uses or only tests use). Inside a package,
  organize by role. A domain's flow — its manager (`XManager`) and its
  use cases — lives in `story-app/src/<domain>/`, where the manager builds its use cases in its
  constructor, and `story-app/src/composition/` builds every module's stores once; the domain
  package keeps its parts and data in role folders: `ports/` (storage promises only this module
  uses, and the records they hand over), `stores/` (port implementations: bundles, repositories,
  cache tables), `strategies/` (the variants behind one of its ports, such as the interview
  question strategies), `pipeline/` (the scene pipeline's stages) and `rules/` (pure
  computation); a role the package lacks gets no folder (`story-settings` and `story-cache`
  are the models). The shared vocabulary is four base packages, split by who reads it, and each
  keeps one folder per origin, a folder importing only the ones before it: `story-format` holds
  `element/` (element kinds, statement facets and the statement schema) and `format/` (file
  format); `story-contracts` holds `contracts/` (AI contracts and catalogs) and `records/` (the
  records the engine hands between modules); `story-rpc` is the contract between the screens and
  the host that answers them, flat
  in `src/`; `story-model` holds `domain/` (pure policies), `paths/` (path rules) and `ports/` (the
  storage contracts one module implements and another reads, with the records they hand over).
  None of the four uses Node (no shared package but `story-host-node` does); the screens read
  the first three as they are.
- Packages ship TypeScript source (no build); every app must resolve `@storyboard/*` identically in
  tsconfig `paths`, esbuild `alias`, and vitest `alias` — keep all three in sync when adding a
  package.
- A use case is one file: its request and result types, the class, and the private methods that
  are its steps. Shared contracts of a workflow go in a module named for what they are
  (`draftGenerationContract.ts`, `novelPipelineContract.ts`), never in a `*Types.ts` grab bag.
- Packages have no runner of their own, so the tests of the shared packages live in the test
  workspace `tests/packages` (`@storyboard/package-tests`): `unit/**/*.spec.ts(x)` (the screens'
  `*.spec.tsx` under jsdom), with their stubs in `stubs/` and the generation harness in
  `harness/`. An app's own tests stay in the app: the CLI and the desktop app use flat
  `test/*.test.ts`. A new app follows the CLI's shape. Git tests
  run against real repositories in a temp directory — never replace them with stubs.

## Naming

- **Files are camelCase, including class modules** (`jobManager.ts` → `class JobManager`). Never
  kebab-case. Existing PascalCase files in `packages/story-ai` and `packages/story-ui` stay as they are —
  no batch renames — but new files are camelCase.
- Acronyms in identifiers capitalize the first letter only: `Ai`, not `AI` (`AiProviderId`,
  `OpenAiProvider`).
- Interfaces split by kind: **substitutable ports/contracts take the `I` prefix**
  (`ICommandHandler`, `IFileSystem`, `IDraftRepository`); **DTOs/records are unprefixed
  `interface` with every field `readonly`**. A structural stand-in for a host type takes the
  `...Like` suffix (`StoryboardConfigurationLike`) — the shape without the import.
- Injection names: dependency bags are `XDependencies`, request/result pairs `XRequest`/`XResult`,
  zod schemas camelCase `xSchema`. A CLI verb is `XCommand implements ICommandHandler`
  (`sceneCreateCommand.ts`), and an RPC handler group in `story-rpc-host` an `XRpc` class
  (`StudioChatRpc`).
- Command surfaces: CLI `<noun> <verb>`, RPC methods dotted `noun.verb` (`cards.list`), the
  desktop app's IPC channels `storyboard:<name>` (`hostChannels.ts`).

## Interfaces and Data Definitions

- **Explicit types everywhere**: every local, class field and function return is annotated, even
  when inferable; each project's eslint enforces it (`explicit-function-return-type`, a
  `no-restricted-syntax` rule against unannotated variables and fields, `no-inferrable-types`
  off). A long anonymous inferred shape gets a named `interface`/`type`.
- **Schema-first at boundaries**: config files, RPC payloads, and workspace files (`.card` etc.)
  are validated by zod schemas. The interface comes first and the schema is annotated with it
  (`const xSchema: z.ZodType<X> = …`), so the compiler checks that the two agree.
- `interface` = record shape (all fields `readonly`); `type` = union/alias. State machines are
  string-literal unions (`SyncState = 'clean' | 'no-remote' | …`); events and outcomes are
  discriminated unions on `kind`/`status`/`ok`.
- **Ports are structural and host-ignorant**: never name a host type — use `uri: unknown`,
  `PromiseLike`, or story-contracts' `DisposableHandle` (`{ readonly dispose: () => void }`). Package code never imports
  `vscode`, even type-only (`import('vscode').X` in a type position counts as a violation).
- Dependency injection is constructor + a single `readonly` deps interface
  (`GenerateDraftUseCaseDependencies` pattern). A repository port only its own module uses is
  declared in that module's `ports/`; one another module reads or implements is declared once in
  `story-model`'s `ports/` (`ISceneRepository`, `ICardRepository`, `IProjectRepository`), together
  with the records it hands over (`SceneRoster`, `CardRoster`); host ports live in `story-host`. A port marks where the
  workspace is stored — a bundle (`WorkspaceScenes implements ISceneRepository`), a cache table, a
  store opened per workspace (`IWorkspaceStores`); it is built once in `story-app`'s composition and
  injected. Logic that only computes over those ports (`StoryLedger`, `SceneContextReader`) is an
  application class, built in the same place, with no port of its own.
- **A class is the unit that holds dependencies or state** (`.claude/rules/architecture.md`,
  "Objects and Functions"): deps through the constructor, steps as `private` methods, the domain
  verbs as public methods, and a method handed out as a callback as an arrow field. Helpers that
  take no dependency stay functions in a module named for the subject; a module whose functions
  all take the same `run`/`container`/`deps` first parameter is a class waiting to be written.
- **A function reads as a table of contents.** A public method or exported function names its
  steps and calls them; each role (a mode branch, the body of a long loop, a check, the message at
  the end) is a `private` method or, outside a class, a small unexported function in the same file,
  and counters carried through a loop are a small private class. Aim for 40 lines; eslint fails a
  function over 60 lines (blank lines and comments not counted) or over complexity 20
  (`scripts/lint/functionSizeRules.cjs`). React/Ink components and hooks, tests and the
  composition roots (`buildServices`, `createCliContainer`, the bootstrap modules) are exempt by
  file in each `.eslintrc.cjs`.
- **Use cases implement `IUseCase<Request, Result>`** (`story-model/src/domain/useCase.ts`):
  one `execute(request)` taking a single request object, expected failures returned through
  `runUseCase` / `failedResult`, never positional arguments. Apps do not call a use case: they call
  a manager verb on `StoryboardApplication` (`app.drafts.generate(…)`, `app.cards.promoteCandidates(…)`,
  `app.novel.run(…)`), and a new verb is added to the manager that owns its domain
  (`packages/story-app/src/managers/`).

## Error Handling and State

- **Two channels, never mixed ad hoc**:
  1. Expected failures the caller acts on are **returned** as discriminated unions —
     `{ ok: false, kind: 'failed' | 'cancelled', message }` (`GenerateDraftResult` pattern).
  2. Programmer/config errors are **thrown** as custom errors following the story-format template:
     `class XError extends Error` with a `code` string-literal union, optional `cause`, and
     `this.name` set. Codes are English kebab-case; messages are Korean.
- Catch-alls live only at the outermost isolation ring (the CLI's `index.ts`: log to stderr, set
  the exit code). A deliberately swallowed side-effect failure says why in a name
  (usageSink: accounting must never fail a paid generation). No silent mid-layer
  catches — a corrupt config file must fail loudly as a typed `ConfigError`, never fall back to
  `{}`. `config.json` is validated against `story-settings/src/rules/configSchema.ts` on every read: a value
  its schema rejects is `ConfigFileError('invalid-value')`, a key nothing reads is reported through
  `onUnknownKey` and kept.
- Prefer explicit refusal over silent fallback: an unknown provider is rejected pre-flight, not
  downgraded to `mock` (which would overwrite a real draft and still exit 0).
- **Providers register themselves**: a provider module calls `registerProviderFactory` when it is
  loaded and `AiProviderRegistry` only looks the id up (`story-ai/src/providers/providerFactory.ts`).
  Adding a provider is its catalog row plus its module, imported from `providers/index.ts`; the
  registry is not edited.
- **Hidden providers**: a catalog row with `isHidden` (`claude-code`, `transport: 'cli'`, and
  `chatgpt`, `transport: 'oauth'`) is a name only when the **home** config file sets
  `providers.<id>.enabled`; a workspace file is never asked, for that key or for `command`,
  `timeoutMs` and `riskAcknowledged`. Anything that shows or accepts a provider name uses the
  available list (`ConfigBridge.getAvailableProviderIds`, `listAvailableProviderIds`, the CLI's
  `availableProviderIds()`), never `aiProviderIds` — that one is for types and for schemas that
  must still read old records. `AiProviderRegistry` is the last gate: off is an unknown provider,
  and the program-run path on without the accepted risk notice is refused
  (`requiresSubscriptionRiskNotice`); the browser-login path has no notice, only a preview warning.
  The keys stay out of the setting catalog, help, completion, README and the changelogs. A
  program-run provider goes through `ICliRunner` (a `story-host` port the app hands in as
  `cliRunner`; `NodeCliRunner` in `story-host-node`), hands the child no `ANTHROPIC_*` variable, starts
  it in an empty directory (so it discovers no `CLAUDE.md` an API provider would not see), and
  reads no credential itself. A browser-login provider waits for the login callback through
  `ILoginCallbackServer` (handed in as `loginCallbackServer`; `NodeLoginCallbackServer`, which only
  the CLI hands in), keeps its session (`OAuthConnection`: host
  id, issued client id, tokens) in the same 0600 `secrets.json` through `SecretStore`, refreshes
  it itself, and turns the provider's usage limit into `AiProviderError('usage-limit')`, which the
  draft use case returns as `reason: 'usage-limit'` and the novel runner and the batch turn into a
  scene-boundary pause. A host that did not hand in the capability a provider needs gets that
  provider refused as not enabled (`AiProviderError('provider-not-enabled')`).
- Process contract (cli): exit 0/non-0 is the API; stdout carries only the result, progress and
  warnings go to stderr.
- State: story content lives in the git workspace only. Engine settings live in the shared
  `~/.storyboard/config.json` (overridden by `<workspace>/.storyboard/config.json`) and API keys in
  `~/.storyboard/secrets.json` at 0600, both read through `ConfigBridge`/`SecretStore`
  (`@storyboard/story-settings`) over the file stores of `@storyboard/story-host-node`, which
  honor `STORYBOARD_HOME` (with tilde expansion). App-operational state that only one app needs
  lives under `~/.storyboard/<app>.json` (`tui.json`, `desktop.json`).

## Parameters and Tables

The rule is one owner per value. A number, a name, or a list that two places must agree on lives in
exactly one file; everything else derives from it.

- **Where a value lives**: tuning numbers a person adjusts go in a JSON data file next to a zod
  schema that documents each knob — the `*.params.json` files listed in **The parameter map** below
  are the models to copy.
  Identifiers and enums stay TypeScript, declared type first: the literal union (or row interface)
  is written out and the table is annotated with it (`type CardCategory = 'character' | 'background';`
  `const cardCategories: readonly CardCategory[] = [...]`) — `providerCatalog`,
  `STORYBOARD_RELATIVE_PATHS`, `pointOfViewCatalog`, `commandCatalog`. No `as const` declarations,
  except that a table keyed by hundreds of names (UI messages, IPC channels) is checked with
  `satisfies` and derives its key type (`keyof typeof table`).
  JSON loses literal types, so never move an enum into one.
- **The layering for generation knobs** is user setting → model profile → pipeline default. A value
  that only one model needs belongs in the model profile, never in the shared default.
- **Setting defaults and bounds** belong to `storyboardSettingCatalog` alone. Read them through
  `booleanSettingDefault` / `integerSettingDefault` / `clampIntegerSetting`; never restate a default
  or a `Math.min`/`Math.max` bound at a call site.
- **Record why a measured value is what it is** next to the value, as `modelProfiles.params.json` does with
  its `measured` block. A number with no provenance cannot be re-tuned.
- **The screens read the real tables**, not copies: `story-ui` imports the catalogs from
  `story-format` and `story-contracts`. Export a table from its package's entry rather than declare
  a second one under `story-ui`.
- **Two homes that cannot be merged** (a prompt resource and its generated module, the screen RPC
  contract and the CLI's verbs) get a test that fails when they disagree — see
  `apps/cli/test/promptResources.test.ts` and `apps/cli/test/parity.test.ts`.
- **`scripts/architecture/check-workspace.mjs` (root `npm run lint`) fails the build** when a literal
  appears outside the file that owns it. Add the pair to `OWNED_LITERALS` when you give a value a single home.
- **Only the Node host uses Node**: every shared package but `story-host-node` also runs where
  there is no Node, so it imports no `node:` or Node built-in module (`BROWSER_PACKAGES` and
  `NODE_HOST_PACKAGE` in `scripts/architecture/check-workspace.mjs`) and uses no Node global: its
  tsconfig carries no Node types (`"types": []`, `"lib"` ES2022 and DOM), so `Buffer`, `process`
  or `NodeJS.*` fail its type-check. It uses the web-standard APIs Node also has instead
  (`crypto.randomUUID()` for ids, `TextEncoder`, `DecompressionStream`), and `story-model`'s
  `Sha256`/`sha256Hex` for content hashes. What it needs from the machine is a `story-host` port
  the app hands in (`IHostProcess`, `ICliRunner`, `ILoginCallbackServer`, …); no package imports
  `story-host-node`.
- **Browser-safe packages**: the screens run in a browser and reach the engine only through the
  RPC contract, so `story-ui` imports only three vocabulary packages — `story-format`, `story-contracts` and `story-rpc`
  (`BROWSER_SAFE_PACKAGES` and `SCREEN_PACKAGE_IMPORTS` in `scripts/architecture/check-workspace.mjs`,
  which fails any other `@storyboard/*` import from `story-ui`). Their `package.json` says
  `"sideEffects": false` so the bundle
  drops the modules the screens do not use; a module of theirs declares and never runs anything
  when it is loaded. A value the screens need from the engine moves into one of the three.

- **One registry reads them all**: `describeParameters` in `packages/story-app/src/parameterRegistry.ts`
  lists every setting, generation knob and prompt sampling value with its origin (workspace, home,
  model profile, default); `storyboard params show` prints it. A new tunable value belongs in one of
  those three catalogs so it shows up there, never in a fourth list.

### The parameter map

Every tunable data file carries the `*.params.json` suffix, so `git ls-files '*.params.json'` lists
them all. Each sits beside the zod schema that documents its knobs and is owned by the package whose
behaviour it changes.

| File | Owner | Holds |
|---|---|---|
| `packages/story-contracts/src/contracts/modelProfiles.params.json` | story-contracts | Per-model measured overrides keyed by their `generation.*` parameter id, with the `measured` block recording where each number came from |
| `packages/story-format/src/format/craftContract.params.json` | story-format | The craft contract every generation prompt carries by default: telling ban, motif repeat limit, stock-gesture blacklist, sentence frames and their rate, interior/action/density rules, scene length multiplier |
| `packages/story-ai/src/prompts/promptVariants.params.json` | story-ai | When a call gets the `xs` or `rich` prompt variant instead of the generic one: compact providers, model name pattern and tasks for `xs`; output floor, long-form tasks and top-tier model keywords for `rich` |
| `packages/story-format/src/format/compositionPresets.params.json` | story-format | What the composition presets build: the omnibus episode count and minimum, the episode thread id prefix and title suffix, the frame/inner/main thread ids and titles |
| `packages/story-drafts/src/pipeline/pipelineDefaults.params.json` | story-drafts | Model-agnostic generation defaults: skeleton ratio, retry limits, similarity thresholds, repetition windows, voice-sample bounds, context budgets, retry-candidate weights, the size of one revise rewrite (`revise.sectionMaxChars`), and the interview knobs (`interview.*`: option count, exploration, off-beat questions, vote weights, distill threshold, skips before an axis is set aside, answers between distills when asking until decided) |

A prompt's `temperature`, `maxTokens`, optional `reasoningEffort` and optional `prefixCacheTtl` (the
cache life of its `## prefix` section, `5m` or `1h`) are not a params file: they sit
in the front-matter of its resource file (`packages/story-ai/src/prompts/resources/<key>.md`), so an
author's override file may carry its own. `reasoningEffort` reaches only a model whose catalog row says
`acceptsReasoningEffort`. After editing a resource, run `npm run build:prompts --workspace
@storyboard/story-ai`; `apps/cli/test/promptResources.test.ts` fails on a stale generated module.

Identifier tables stay TypeScript (declared type first) and live with their owner:
`providerCatalog.ts`, `settingCatalog.ts` and `generationParameters.ts` (story-contracts `contracts/`; the last names every
`generation.*` knob the model profiles and a `--params` file may move), `project.ts` / `paths.ts` / `narrator.ts`
(story-format `format/`), `commands/catalog.ts` (cli).

Adding a params file means: the `*.params.json` suffix, a sibling zod schema, a row in this table.

## Shared Package References

- Direction: apps import `@storyboard/*` entry points only; packages import other packages (declared
  ones only) — never `vscode` or app code, the engine packages no browser-only API, and no package
  but `story-host-node` a Node builtin; no package imports `story-host-node`. Four layers
  (`scripts/architecture/check-workspace.mjs`): `story-app` on top imports any package; beside it
  the screen packages (`SCREEN_PACKAGE_IMPORTS`) import what that table lists — `story-ui` the
  browser-safe packages, `story-rpc-host` `story-app` and the base packages — and no package
  imports them; the module
  packages (`MODULE_PACKAGES`) sit side by side and import only base packages; the base packages
  import only the ones after them in `BASE_PACKAGE_ORDER` (`ai ← host-node ← settings ← bundles ←
  cache ← host ← model ← rpc ← contracts ← format`, read «imports»). No package but a screen
  package imports `story-rpc`: only the screens, the host that answers them and the desktop app
  speak it.
- **The flow of a domain lives in story-app.** A domain package's entry exports the parts and
  data `story-app`'s flows use; the flow itself — use cases and manager — is in
  `story-app/src/<domain>/`, so reading `story-app` shows how the engine runs.
- **A module package does not import another module package.** It imports only the base packages
  (`story-format`, `story-contracts`, `story-model`, `story-host`, `story-cache`, `story-bundles`,
  `story-settings`, `story-ai`). What
  two modules both read is a contract in `story-model`'s `ports/`, implemented by the module that
  owns the data; a pure rule two modules both apply lives in `story-model`'s `domain/` (or `paths/`
  for a path rule); a flow that needs two modules lives in `story-app`. A module that needs another
  module's store takes its `story-model` port through the constructor, and `story-app`'s
  `composition/` hands in the implementation (a per-work store as an opener function).
  Inside a package, never import the package's own name: import the defining module through its prefix.
- **Every imported workspace package must be declared in that consumer's `package.json`**, and
  every declared one must be imported — do not rely on app-level aliases happening to resolve it.
  An app counts its tests and scripts too (`checkDeclaredWorkspaceDependencies` in
  `scripts/architecture/check-workspace.mjs`).
- App-specific bans are build failures: the CLI must not import the engine's pipeline assembly
  symbols (`refusePipelineAssembly` in `scripts/architecture/runner.mjs` owns the list), and no app
  imports a package outside `APP_IMPORTABLE_PACKAGES` (`story-app`, `story-format`,
  `story-contracts`, `story-model`, `story-host`, `story-host-node`, `story-settings`;
  `refuseEnginePackages`), plus `story-rpc` and the screen packages for an app with screens alone
  (`canImportRpcContract`, `canImportScreens`; the desktop app).
- When a utility is needed in a second app or package (atomic write, hashing, a logger contract),
  promote the existing one into a shared package instead of re-implementing it locally.

## Module Aliases

Two kinds of reference, two mechanisms. The architecture checks enforce both.

- **Inside an app**: `@/` maps to that app's `src/`, and every import of a source module uses it —
  `./sibling` and `../` are both build failures, so a file reads the same wherever it sits. Only a
  data or style file beside its module (`./x.params.json`, `./styles.css`) stays relative, since no
  alias reaches it. Tests import what they test through `@/` as well. The desktop app's main
  process, preload script and renderer share its `@/`, one folder each, and its architecture check
  keeps them apart: the main process reads only the preload script's channel names
  (`.claude/rules/desktop.md`).
- **Inside a package**: a Node subpath import declared in the package's own `package.json`
  (`#novel/`, `#model/`, `#ai/`, `#git/`). It is **not** a bundler alias, and that is
  the point: apps bundle package source, and a bundler's alias table is global, so a package using
  `@/` would silently resolve to the *app's* `src/` — a wrong file, no error, in a green build.
  Every import of the package's own modules uses its prefix, `./sibling` included. A package must
  never use another package's prefix. `story-ui`'s `#ui/` is also in its tsconfig `paths` (and in
  the desktop renderer's, which bundles it), because its `.ts` and `.tsx` modules mix.
- **Inside a package, name the defining module**: never the package's own entry file
  (`#model/index`, `#novel/index`) or a folder barrel (`#ai/ai/index`); those re-export whole
  layers and hide where a name lives. `scripts/architecture/check-workspace.mjs` fails on one. An
  entry file or a folder `index` may itself gather barrels, and an import with no bindings (the
  provider registrations, `import '#ai/ai/providers/index'`) names nothing, so both are allowed.
- **Across packages**: the package name (`@storyboard/story-model`), never a path.
- **One source of truth**: a project's own `tsconfig.json` holds its `paths`; `scripts/aliases.mjs`
  reads it and hands the same table to esbuild, Vite and Vitest. Never restate a path in a bundler
  config. Note that TypeScript replaces `paths` wholesale when a child config declares it, so a
  project that needs `@storyboard/*` repeats `@/*` in its own block rather than inheriting it.
- **`tsconfig.base.json`** at the repo root holds the shared compiler options; every workspace
  extends it and adds only its own `types`, browser `lib`, and `paths`.
