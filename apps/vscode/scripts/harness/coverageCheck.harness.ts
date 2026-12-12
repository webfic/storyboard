import { test } from 'vitest';

import type { CheckDraftCoverageResult, DraftReading } from '@storyboard/story-app';

import { summarizeSceneCoverage, type SceneCoverageReport } from './sceneCoverageReport';
import { createUsageSummary, type UsageSummary } from './usageSummary';
import { createHarnessApplication, type HarnessApplication } from './harnessApplication';

const workspace: string | undefined = process.env.SCENE_WS ?? process.env.GUERRILA_WS;
if (workspace === undefined) {
  throw new Error('Set SCENE_WS to the workspace this harness should read.');
}
const sceneStem: string = (
  process.env.SCENE_FILE ??
  process.env.GUERRILA_SCENE ??
  '01-first-meeting.card'
).replace(/\.card$/, '');
const provider: string | undefined = process.env.SCENE_PROVIDER ?? process.env.GUERRILA_PROVIDER;
const model: string | undefined = process.env.SCENE_MODEL ?? process.env.GUERRILA_MODEL;

test('check scene coverage of current draft', async () => {
  const usage: UsageSummary = createUsageSummary();
  const { application, workspaceRoot }: HarnessApplication = createHarnessApplication({
    workspacePath: workspace,
    ...(provider === undefined ? {} : { provider }),
    ...(model === undefined ? {} : { model }),
    onUsage: usage.onUsage,
  });

  try {
    await application.workspace.prepare(workspaceRoot);
    const reading: DraftReading | undefined = await application.drafts.readDraft(
      workspaceRoot,
      sceneStem,
    );
    if (reading === undefined) {
      throw new Error(`draft/${sceneStem}.md 가 없습니다.`);
    }

    const checked: CheckDraftCoverageResult = await application.drafts.checkCoverage({
      workspaceRoot,
      sceneStem,
      text: reading.draft.body,
    });
    if (!checked.ok) {
      throw new Error(checked.message);
    }

    const report: SceneCoverageReport = summarizeSceneCoverage(checked.issues, checked.beats.length);
    console.log(
      `COVERAGE total=${report.totalBeats} missing=[${report.missing.join(',')}] outOfOrder=[${report.outOfOrder.join(',')}] coveredRatio=${report.coveredRatio.toFixed(3)}`,
    );
    for (const issue of checked.issues) {
      console.log(
        `#${issue.index} ${issue.status} — ${issue.note ?? ''} :: ${checked.beats[issue.index - 1] ?? ''}`,
      );
    }
  } finally {
    usage.print();
    await application.dispose();
  }
}, 600_000);
