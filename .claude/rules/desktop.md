# Desktop App Development

Follow these rules when changing the desktop app (`apps/desktop`, `storyboard-desktop`, Electron).
It is a window over the same engine the CLI runs: its main process builds `StoryboardApplication`
and answers the screens, and its window draws the shared screens (`@storyboard/story-ui`, see
`.claude/rules/screens.md`). The window shows the tabs 원고 (the writer's desk with the novel run
drawer), 설정집 and 스튜디오, with 설정 at the right; the File menu's «새 작품…» picks an empty
folder (the screens then ask for the new work's contract) and «작품 열기…» picks a work folder.

## Three Processes, Three Folders

- `src/main/` is Electron's main process. It owns the engine, the file system, dialogs and menus.
  `main.ts` only starts `DesktopApplication` when Electron is ready and disposes it before quitting.
  `DesktopApplication` builds `StoryboardApplication` from the Node host adapters
  (`NodeFileSystem`, `NodeWorkspaceLocator`, `NodeSqlDatabaseHost`, `NodeHostProcess`,
  `NodeCliRunner` and the settings file stores from `story-host-node`, `SecretStore` and
  `ConfigBridge` from `story-settings` over those stores, `DesktopLogger`) with the run-lock owner
  `'desktop'`, builds the handlers (`ScreenRpcHandlers`) and attaches a `ScreenRpcServer` from
  `story-rpc-host` to the window through `IpcRpcChannel`.
- `src/preload/` is the preload script, the only bridge between the two. `preload.ts` exposes
  `window.storyboardHost` (`send`, `onMessage`, `onWindowLeaving`, `readCurrentWork`) through
  `contextBridge`, and `hostChannels.ts` names the IPC channels (`storyboard:<name>`).
- `src/renderer/` is the window: a browser page (`index.html`) whose `renderer.tsx` draws
  `StoryboardScreens` over `PreloadRpcTransport`, with `theme.css` defining the theme variables the
  screens read.
- `apps/desktop/scripts/check-architecture.mjs` holds the direction: `main` imports only `main` and
  `preload` (for the channel names), `preload` and `renderer` only themselves, and no cycles. Every
  source import goes through `@/` (`apps/desktop/src/`), and the app imports only what
  `refuseEnginePackages` allows an app with screens (`canImportRpcContract`, `canImportScreens`).

## Main Process

- The app owns no orchestration, exactly like the CLI: what the main process and the screen
  handlers do is call manager verbs on `StoryboardApplication`. It never constructs an engine
  class or strings together a flow here; a flow the CLI also needs becomes one manager verb.
- Dispose what the engine holds: on quit, dispose the channel subscription, stop the programs
  `NodeCliRunner` still runs (`killRunningCliChildren` from `story-host-node`) and `await`
  `StoryboardApplication.dispose()` (it closes the cache databases). Opening
  another work disposes the running engine before building the next one.
- The page never goes away with text it has not saved: before the window closes, the app quits or
  another work opens, `UnsavedTextGuard` (`DesktopWindow.canLeaveWork`) asks the page to finish
  saving and waits for its answer, while the engine that saves it still runs. When something is
  not saved, or the page does not answer, the writer decides in a dialog.
- A piece of main-process work is a class under `src/main/` with its dependencies through the
  constructor. Take Electron objects as narrow `Pick<…>` types (`IpcRpcChannel`, `WorkspacePicker`)
  so a test hands in a fake.
- Avoid expensive work before the window opens.

## Preload Bridge

- Keep the bridge narrow and typed. A new capability is a channel in `hostChannels.ts`, a function
  in `preload.ts` and its type in `src/renderer/storyboardHost.ts`. Never expose `ipcRenderer`, a
  Node module or a generic invoke to the window.
- The screens reach the engine through the one message channel (`storyboard:screen-message`),
  carrying the RPC envelopes of `story-rpc`. Only a fact the window needs before its first request
  (`readCurrentWork`) and the question it answers before it goes away (`onWindowLeaving`) get
  channels of their own.
- `IpcRpcChannel` answers only the window it was made for (`event.sender`) and drops a message to
  a window that is gone.

## Renderer

- The renderer is a browser. It never imports a Node module, `electron` or an engine package: it
  imports `@storyboard/story-ui` and its own `@/renderer/` modules, and `tsconfig.renderer.json`
  gives it DOM types, no Node types, and only the browser-safe packages.
- Keep `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false` on the window
  (`DesktopWindow`).
- `index.html` carries the Content Security Policy: scripts from `'self'` only, no `unsafe-eval`.
  A resource the page needs widens it by that one source, never by a wildcard.
- The page loads from disk, so vite builds it with relative asset paths (`base: './'`).

## Build and Run

- `npm run build --workspace storyboard-desktop`: esbuild bundles the main process and the preload
  script as CommonJS (`esbuild.config.mjs`: `electron` external, the SQLite WebAssembly copied
  beside the bundle), and vite bundles the renderer (`vite.config.mjs`).
- `npm run start --workspace storyboard-desktop` builds and opens the window.
- `lint` runs eslint, both type-checks (`tsconfig.json` for main and preload,
  `tsconfig.renderer.json` for the renderer) and the architecture check; `test` runs
  `apps/desktop/test`.
- The desktop app is not packaged: a release ships the CLI (`.claude/rules/release.md`).

## Settings and State

- Settings live in the shared `~/.storyboard/config.json` and the work's
  `.storyboard/config.json`, keys in `~/.storyboard/secrets.json`, through `story-settings` over
  the file stores of `story-host-node`, as for the CLI. The screens reach them only through the settings desk.
- App-only state lives in `~/.storyboard/desktop.json` (`WorkspacePicker`: the last opened work).

## Error Handling

- An expected failure of a screen request goes back to the screen as an RPC error response
  (`ScreenRpcServer`), and the screen shows it.
- Log enough context for debugging through `DesktopLogger`, but never log secrets.
- Prefer graceful degradation over failing start-up: with no work open, the engine starts on the
  home folder and the screens show that no work is open.
