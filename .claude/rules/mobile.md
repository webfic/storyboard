# Phone App Development

Follow these rules when changing the phone app (`apps/mobile`, `storyboard-mobile`). It is a PWA:
the page draws the shared screens (`@storyboard/story-ui`, see `.claude/rules/screens.md`) and a
web worker runs the same engine the CLI and the desktop app run. Nothing runs on a server: the
works, the settings and the keys stay in the phone's browser storage, and the AI providers are
called from the worker.

## Two Threads, Three Folders

- `src/worker/` holds the engine. `engineWorker.ts` opens the origin private file system and the
  SQLite pool once and hands every message to `MobileEngineHost`, which builds one
  `StoryboardApplication` per open work from the browser host adapters (`story-host-web`) with
  `SingleWorkspaceLocator`, `callsProvidersFromBrowser: true` and the run-lock owner `'mobile'`,
  builds the handlers (`ScreenRpcHandlers`) and attaches a `ScreenRpcServer` through
  `WorkerRpcChannel`. Opening another work disposes the running engine first, and requests are
  answered one at a time.
- `src/ui/` is the page: `main.tsx` takes the window lock, starts the worker and draws `MobileApp`
  (the work shelf, then `StoryboardScreens` over `WorkerConnection`).
- `src/shared/hostMessages.ts` names the messages between them: the screen RPC envelopes travel on
  the `screen` channel, and the host requests (`list-works`, `open-work`, `create-work-folder`)
  and the `work-changed` notice on their own.
- `apps/mobile/scripts/check-architecture.mjs` holds the direction: `ui` and `worker` import only
  themselves and `shared`, `shared` only itself; every source import goes through `@/`, and the
  app imports only what `refuseEnginePackages` allows an app with screens.

## Storage

- The origin private file system is the phone's disk: `/home/.storyboard/config.json` and
  `secrets.json` are the home settings and keys, and each work is a folder under `/works/`.
  `WorkShelf` lists and names the folders; the engine owns everything inside a work.
- The config files are read when a work opens (`PreloadedConfigFileAccess`) and every change is
  written back in order; a failed write is logged, never dropped silently.
- The cache database lives in the SQLite OPFS pool (`SqliteWasmDatabaseHost`). Its handles are
  exclusive, so only one window may hold the engine: `engineWindowLock.ts` takes a Web Lock and a
  second window shows `AlreadyOpenNotice` instead of starting a worker.
- The engine's own writes are the only changes, so `NoticingFileSystem` turns them into the
  screens' `cards.listChanged` and `scenes.listChanged` through `WorkChangeNotices`.

## Page

- `index.html` carries the Content Security Policy: scripts from `'self'` (and
  `'wasm-unsafe-eval'` for SQLite), workers from `'self'`, and `connect-src` only for the provider
  APIs. A new provider or service widens it by its one origin.
- The theme comes with `story-ui`; `src/ui/phone.css` overrides only what a phone needs (the font
  size, the safe areas). `tailwind.config.cjs` extends `story-ui`'s config with `src/ui`, so a
  class only the phone's own pages use is generated too.
- On a narrow screen `StoryboardScreens` puts the desk's four places in bottom tabs (원고,
  설정집, 실행, 스튜디오): the novel run drawer becomes the 실행 tab, and 설정 stays at the top.
  The 실행 tab's «원고 받기» hands the assembled manuscript over as a file
  (`manuscript.export`), since the work's files stay inside the browser.
- `public/sw.js` keeps an offline shell of the built app; the dev server never registers it.

## Build and Run

- `npm run build --workspace storyboard-mobile` bundles the page and the worker with vite
  (`vite.config.mjs` reads both tsconfigs for its aliases); `npm run start` serves the dev page and
  `npm run preview` the built one.
- `lint` runs eslint, both type-checks (`tsconfig.json` for the page, `tsconfig.worker.json` for
  the worker with the WebWorker library) and the architecture check; `test` runs `apps/mobile/test`
  in Node over a memory OPFS and the Node build of SQLite WASM.
- The phone app is not released yet: a release still ships the CLI (`.claude/rules/release.md`).
