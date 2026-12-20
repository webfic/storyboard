# Screen Development

Follow these rules when changing the screens (`packages/story-ui`) or the side that answers them
(`packages/story-rpc-host`). The screens are a window's content — studio, cards, scenes,
settings — and any app with screens draws them; today that is the desktop app
(`.claude/rules/desktop.md`).

## Two Packages, One Contract

- `@storyboard/story-ui` draws the screens with React and tailwind. Its own modules go through
  `#ui/`, declared in its `package.json` and repeated in its tsconfig `paths` because `.ts` and
  `.tsx` modules mix. Its entry exports `StoryboardScreens` (with the `StoryboardWork` it shows) and
  the transport port `IRpcTransport` (`send`, `onMessage`).
- `@storyboard/story-rpc-host` answers them over the engine: `ScreenRpcServer`
  (`attach(channel)`, `publish(method, payload)`) over the port `IRpcChannel`, and
  `ScreenRpcHandlers`, which builds every handler group from `StoryboardApplication` — one `XRpc`
  class each (`CardRpc`, `SceneRpc`, `AiRpc`, `SettingsRpc`, `StudioChatRpc`, …). Its own modules
  go through `#rpc-host/`.
- `@storyboard/story-rpc` is the contract between them: the method table (`registry.ts`) with a zod
  schema for every request and response payload, the envelope (`envelope.ts`) and the payload
  shapes.
- They are the screen layer of `scripts/architecture/check-workspace.mjs`
  (`SCREEN_PACKAGE_IMPORTS`): `story-ui` imports only the browser-safe packages (`story-format`,
  `story-contracts`, `story-rpc`) and no Node module, `story-rpc-host` imports `story-app` and the
  base packages, no package imports a screen package, and only the screen packages import
  `story-rpc`. Of the apps, only an app with screens imports them (`refuseEnginePackages`,
  `canImportScreens`).

## Messaging

- A screen draws over the `IRpcTransport` the app hands to `StoryboardScreens`; a component takes
  it with `useScreenTransport()` and never reaches for a window global or a host API.
- Every call is a method of the `story-rpc` contract, made through
  `callRpc(transport, method, payload)`: a request envelope with its own id (`createRequestId`),
  answered by the response that carries the same id. A new call is a row in `registry.ts` with its
  request and response schemas, a handler in the `XRpc` class of its domain, and its row in the CLI
  parity test (`.claude/rules/cli.md`).
- The host validates before acting: `ScreenRpcServer` parses every request against the contract's
  schemas and answers one that fails with an error response (`malformed-request`,
  `validation-error`). A handler still treats paths, card ids and other payload values as
  untrusted input.
- A handler calls manager verbs on `StoryboardApplication`, as an app does; the flow behind a
  screen lives in `story-app`, never in a handler.
- Long work reports progress as published events (`{ type: 'event', method, payload }` through
  `ScreenRpcServer.publish`: `studio.chat.progress`, `ai.generateStream.chunk`), which a screen
  listens to with `useHostMessages`; the request itself answers when the work is done.
- The screens never call an editor: no RPC opens a file in an editor, previews a diff or runs a
  host command.

## Security

- No secrets in the screens. A key travels one way, from the field the writer types it into
  (`secrets.writeApiKey`), and the host answers only `hasApiKey`; a stored key is never sent to a
  screen.
- Render user and model text as text (React escapes it); never `dangerouslySetInnerHTML`.
- The page that hosts the screens carries a Content Security Policy without `unsafe-eval` (the
  desktop's `src/renderer/index.html`).

## UX

- Style through the `sb-*` tailwind tokens (`packages/story-ui/tailwind.config.cjs`), which read
  the theme variables the host page defines (the desktop's `src/renderer/theme.css`; the variable
  names are `--sb-*`). Do not hard-code a theme color in a component.
- Keep a screen responsive while the host works, and show loading, empty (`EmptyState`, no work
  open), cancellation and error states explicitly. A failed `callRpc` rejects with the host's
  message, and the screen shows it. A read that failed shows the reason with a retry
  (`FailureNotice`), never the loading text or the empty state.
- Screen state is transient: the engine's files are the source of truth, and a screen asks the
  host again rather than keep its own copy of persisted state. The one thing the window keeps is
  text the writer typed that is not saved yet (`UnsavedDrafts`, made once by `ScreenFrame`): a
  screen saves it before it goes away, and a failed save keeps the text and says so on every tab.

## Tests

- The screens are tested in `tests/packages/unit/story-ui` (`*.spec.tsx` under jsdom with React
  Testing Library) over a stub transport (`tests/packages/stubs/screenTransport.tsx`), the handlers
  in `tests/packages/unit/story-rpc-host` (`tests/packages/stubs/screenServer.ts`).
- Keep message handling testable apart from rendering, and cover the loading, empty, error and
  cancellation states rather than relying on screenshots.
- Lint and the tests do not bundle the screens: after a change in `story-ui`, also run
  `npm run build --workspace storyboard-desktop`.

## Reference Pattern

Cline's `webview-ui` is a useful reference for a mature React UI over message passing. Grow the
screens only as far as a need requires.
