---
name: scene-quality
description: >-
  Iteratively test and improve a Storyboard workspace scene's generated draft
  toward ground-truth (gt) quality on four narrative axes (서사력·연결성·장면구분·전환).
  Runs generate -> coverage -> evaluate-vs-gt -> diagnose -> fix+test -> regenerate
  with a PM + evaluator + tester agent team. Use when asked to improve scene
  generation quality, score a draft against gt, or harden the pipeline against a
  quality regression.
---

# Scene generation quality loop (storyboard)

> Canonical copy. The Cursor mirror `.cursor/skills/scene-quality/SKILL.md` must stay in sync.

Pushes one workspace scene's generated draft toward its human-written gt. The pipeline (extraction → persona → dialogue → chunked format) lives in `packages/story-ai/src/`; this skill drives it headlessly, measures quality objectively + qualitatively, and tunes code/data until the four axes pass.

The harness and the unit tests live in `tests/packages` (`@storyboard/package-tests`); run them through `npm run <script> --workspace @storyboard/package-tests`, which starts them in that folder (the harness include glob resolves against the current working directory; `npx vitest` from the repo root collects zero tests). Give `SCENE_WS` an absolute path for the same reason.

## Inputs

- workspace path (a Storyboard project dir with `scene/`, `gt/`, `character/`, `background/`, `.storyboard/project.json`)
- scene bundle `scene/NNN-slug.card/`; its gt is `gt/NNN-slug.md`

If not given, ask for the workspace path and scene file before starting.

## Invariants (non-negotiable)

- **The source scene bundle (`scene/NNN-slug.card/`) is IMMUTABLE.** Never edit or augment it. Quality must come from the pipeline (`packages/story-*`) + the workspace cards.
- **gt is the evaluation ORACLE only.** It may inform character/background cards, but must NEVER be injected into generation prompts.
- **Provider:** claude (Sonnet 5) default. Every provider is metered, so each iteration costs real money — say so before a full regeneration. Switch with `SCENE_PROVIDER=openai|google`.
- **Every `packages/story-*` change is tested** by the test-engineer; **commit per validated feature, never batch** (the user verifies via commits). Branch first if on `main`.
- A full regeneration is ~30–50 CLI calls / ~40–90 min. Plan iterations; don't poll — background tasks notify on completion.

## Team

- **PM (you):** orchestrate the loop, pick the single highest-leverage gap each cycle, decide gates.
- **Evaluator (`scenario-analyst`):** score the draft vs gt using `./rubric.md`. Read-only — never generates or edits a draft.
- **Tester (`test-engineer`):** write/maintain unit tests under `tests/packages/unit/` for each `packages/story-*` change (`npm run test --workspace @storyboard/package-tests`).
- Optional: a general/`debugger` helper for `packages/story-*` edits, a general helper to fill workspace cards.

## Loop

1. **Generate** (writes `draft/NNN-slug.md`):
   `npm run cli:build && node apps/cli/dist/index.mjs draft generate <NNN-slug> --workspace <ws> --force --provider claude --model claude-sonnet-5`
   Back up each iteration to `<ws>/draft-history/` before regenerating.
2. **Objective coverage:**
   `SCENE_WS=<absolute ws path> SCENE_FILE=<NN-slug.card> npm run harness --workspace @storyboard/package-tests -- coverageCheck`
   Read `coveredRatio` + `missing` / `outOfOrder` beat indices (the `checkSceneCoverage` feature).
3. **Qualitative eval:** hand the draft + gt + source to `scenario-analyst`; it scores with `./rubric.md` (gate A, 4 axes, 6-dim /30).
4. **Diagnose** the single highest-leverage gap (gate-A failures first: truncation/order).
5. **Fix** in `packages/story-drafts/` or `packages/story-ai/` (pipeline/prompts) and/or workspace cards. Tester adds tests for any engine change. For cards, only `voice`/`aliases`/`traits`/`description` (+`name`/`role`) actually affect generation — see `docs/card-parameter-impact.md`.
6. **Regenerate → re-score.** Loop until all four axes ≥4 and coveredRatio → 1.0. Then commit per feature.

Useful knobs: `SCENE_PROVIDER=openai|google` (switch provider), `SCENE_REVISE=0` (skip the post-gen revise loop to save API cost), `SCENE_MODEL=<id>`. Legacy `GUERRILA_*` env names still work as a fallback.

## Known levers & pitfalls (from prior runs)

- **Format truncation/meta-leak:** the final format step must run in CHUNKS (`chunkDialoguePiecesByBudget`) or a long scene's tail is dropped (coveredRatio collapses) or an LLM meta-message ("분량 한계라 연재형/압축형 중 고르라") leaks into the manuscript at a chunk boundary; `looksLikeFormatMetaLeak` guards the leak.
- **Over-segmentation:** situation extraction must be granularity-controlled ("장면 단위로 묶되 빠짐없이"), else it splits to 50+ beats and blows up time + length.
- **Premature character entry:** forbid staging not-yet-arrived characters, or an anticipated character appears too early (out-of-order first meeting).
- **Card reality:** only ~6 card fields reach generation; background only when the scene has `frontmatter.location`. See `docs/card-parameter-impact.md`.

## References

- Rubric: `./rubric.md` (mirror of `docs/scene-quality-rubric.md` — keep both in sync)
- Generation: the CLI (`apps/cli`), which runs the same engine as the desktop app. Coverage probe: `tests/packages/harness/coverageCheck.harness.ts`, `tests/packages/vitest.harness.config.ts`
- Coverage feature: `AiService.checkSceneCoverage`, `packages/story-contracts/src/contracts/sceneCoverage.ts`, task `sceneCoverage`
- Parameter impact: `docs/card-parameter-impact.md`
- Pipeline: `packages/story-drafts/src/pipeline/scene/sceneGenerationPipeline.ts`, `packages/story-ai/src/prompts/`
