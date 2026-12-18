# Testing and Verification

Use project-defined scripts and keep verification appropriate to the current repository maturity.

## Before Running Commands

- Inspect `package.json` first. From the repo root, `build`/`lint`/`test` drive every app (`lint` and `test` also the package tests in `tests/packages`), and `check:architecture`, `cli:build` and `version:sync` are the remaining root scripts. Everything else lives in an app's own manifest.
- Prefer existing scripts over ad-hoc commands.
- Do not assume script names; each workspace defines its own (the desktop app's `start` and `typecheck`, the package tests' `harness`).

## Recommended Verification Layers

When available, run these from the repo root:

```bash
npm run lint
npm test
npm run build
```

For screen work (`packages/story-ui`, `apps/desktop/src/renderer`), also run `npm run build --workspace storyboard-desktop`: lint and the tests type-check the screens but do not bundle them.

Run focused tests first for narrow changes. Broaden verification when shared behavior, message contracts, persistence, or the desktop app's lifecycle code changes.

Mock external APIs, subprocesses, Git repositories, and network access in unit tests by default.

## Desktop App Testing

- Test the main process's classes without Electron: hand them fakes of the narrow Electron types they take (`apps/desktop/test`: `IpcRpcChannel` over a fake `ipcMain` and `webContents`, `WorkspacePicker` over a fake dialog).
- Test the screen handlers without a window, in `tests/packages/unit/story-rpc-host`.

## Screen Testing

- Screens are tested in `tests/packages/unit/story-ui` (`*.spec.tsx` under jsdom with React Testing Library) over a stub transport (`tests/packages/stubs/screenTransport.tsx`).
- Keep message handling testable separately from visual rendering.
- Test loading, empty, error, and cancellation states.
- Avoid relying only on screenshots for logic verification.

## Manual Verification

If automated scripts do not exist yet, state that verification is limited and manually inspect:

- File paths and imports.
- The RPC contract (`packages/story-rpc/src/registry.ts`) against its handlers in `story-rpc-host` and its row in the CLI parity test.
- Message contracts between the screens and the host.
- TypeScript syntax and obvious runtime issues.
