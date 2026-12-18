import type { SceneCoverageIssue } from '@storyboard/story-contracts';

export interface SceneCoverageReport {
  readonly totalBeats: number;
  readonly missing: readonly number[];
  readonly outOfOrder: readonly number[];
  readonly coveredRatio: number;
}

export function summarizeSceneCoverage(
  issues: readonly SceneCoverageIssue[],
  totalBeats: number,
): SceneCoverageReport {
  const byIndex = (a: number, b: number): number => a - b;
  const missing: number[] = issues
    .filter((issue) => issue.status === 'missing')
    .map((issue) => issue.index)
    .sort(byIndex);
  const outOfOrder: number[] = issues
    .filter((issue) => issue.status === 'out-of-order')
    .map((issue) => issue.index)
    .sort(byIndex);
  const coveredRatio: number = totalBeats === 0 ? 1 : (totalBeats - missing.length) / totalBeats;

  return { totalBeats, missing, outOfOrder, coveredRatio };
}
