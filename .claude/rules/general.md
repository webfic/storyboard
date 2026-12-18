# General Development Rules

This file captures high-signal guidance for working on `storyboard`.

## When to Update These Rules

Suggest updates when:

- The user corrects an assumption about project architecture or workflow.
- A change requires touching files that were not obvious from the request.
- A non-obvious convention is discovered after investigation.
- A repeated mistake could be prevented by documenting a rule.
- The user explicitly asks to add project memory or agent instructions.

Avoid adding generic programming advice that can be inferred from standard TypeScript, React or Electron practices.

## Project Assumptions

- `storyboard` is three apps over one engine: a CLI, a desktop app (Electron) and a phone app (a PWA running the engine in a web worker). The CLI is the reference implementation.
- Cline is a reference project, not a dependency contract.
- The repository is currently minimal, so distinguish existing implementation from intended architecture.
- Prefer incremental scaffolding over copying Cline's full structure prematurely.

## Development Guidelines

- Before running verification commands, inspect `package.json` for available scripts. From the repo root, `build`, `lint`, and `test` fan out to **every app**; `version:sync` keeps every app on the root version.
- Run an app's own scripts (`start`, `typecheck`, `check:architecture` in `apps/desktop`) from its folder, or as `npm run <script> --workspace storyboard-desktop`.
- Keep the desktop app's main process, preload script and renderer apart, and the engine apart from the screens (`.claude/rules/desktop.md`, `.claude/rules/screens.md`).
- Keep the message and state types the screens and the host share in `story-rpc`.
- Use explicit names: RPC methods dotted `noun.verb`, the desktop app's IPC channels prefixed `storyboard:`.
- Apply the clean code standards in `.claude/rules/clean-code.md` when writing or reviewing code.
- Use import aliases: `@/` → the app's own `src/` (`apps/cli/src/`, `apps/desktop/src/`), and a package's own prefix inside it (`#ui/` in `story-ui`, `#rpc-host/` in `story-rpc-host`). Every import of a source module goes through its alias, `./sibling` included.
- Do not commit generated build output unless the packaging workflow requires it.
- Do not store API keys, tokens, or personal workspace paths in committed code.

## Documentation Sync

- Update the repo-root `README.md` and `README.en.md`, `apps/cli/README.md` and related docs for new commands, settings, configuration, or user-facing behavior.
- Update tracked architecture documents when product scope, file formats, or runtime boundaries change.
- Rules live canonically in the repo-root `.claude/rules/` (Claude Code is the main tool). When agent policy changes, update `.claude/rules/` and mirror it to the repo-root `.cursor/rules/` (Cursor) and `AGENTS.md` (Codex).
- Skills live canonically in the repo-root `.claude/skills/` and are mirrored to `.cursor/skills/`.
- Update the repo-root `CLAUDE.md` only when the `.claude/rules/` import index changes.

## Release

For version bumps, changelog cuts, the CLI tarball, and tags, see **`.claude/rules/release.md`** (and the `prepare-release` skill).

## Reference Project Usage

When using a local Cline checkout as reference:

- Look for architectural patterns, lifecycle handling, message passing, and testing strategy.
- Avoid importing unrelated domains such as Cline-specific providers, protobuf services, marketplace features, or CLI logic unless the user asks for them.
- Simplify patterns for this repository's current maturity.
