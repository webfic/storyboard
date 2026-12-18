import {
  countMissingSegmentMarkers,
  findThinDialogueBeats,
  type SceneBreakPlan,
} from '#drafts/pipeline/sceneBreakPlan';
import type { ResolvedSceneGenerationTuning } from '#drafts/pipeline/sceneGenerationTuning';
import type { SectionViolation } from '#drafts/pipeline/sectionValidation';
import type { StyleDirective } from '@storyboard/story-contracts';
import { describeBeatTime, type SceneBeat } from '@storyboard/story-format';

export function beatText(beat: SceneBeat | undefined): string | undefined {
  return beat === undefined ? undefined : typeof beat === 'string' ? beat : beat.text;
}

export function listBeatTimes(beats: readonly SceneBeat[] | undefined): string[] {
  return (beats ?? []).flatMap((beat) =>
    typeof beat === 'string' || beat.time === undefined ? [] : [describeBeatTime(beat.time)],
  );
}

export interface SkeletonContextFacts {
  readonly canonFactLines?: readonly string[];
  readonly chronologyLines?: readonly string[];
}

const chronologyNote: string =
  '앞 씬이 끝난 뒤 이 씬이 시작되기까지 흐른 때와, 그 사이 인물이 화면 밖에서 한 일이다. 이 일을 장면으로 다시 그리지 말고, 필요할 때만 인물의 말이나 생각으로 비춘다. 시점 인물이 모르는 일은 시점 인물이 아는 것처럼 쓰지 않는다. «아직 밝히지 않은 일»은 본문에서 드러내지 않는다.';

export function buildSkeletonContext(
  previousContext: string | undefined,
  facts: SkeletonContextFacts,
): string | undefined {
  const { canonFactLines, chronologyLines } = facts;
  const sections: string[] = [
    canonFactLines && canonFactLines.length > 0
      ? `[설정 메모]\n${canonFactLines.map((line) => `- ${line}`).join('\n')}\n(작가 참고용 배경지식이다. 인물이 아직 모르는 사실을 대사·사건으로 드러내지 마라.)`
      : undefined,
    previousContext,
    chronologyLines && chronologyLines.length > 0
      ? `[씬 사이]\n${chronologyLines.map((line) => `- ${line}`).join('\n')}\n(${chronologyNote})`
      : undefined,
  ].filter((section): section is string => Boolean(section));

  return sections.length > 0 ? sections.join('\n\n') : undefined;
}

export function missingBeatsViolation(missing: readonly string[]): SectionViolation[] {
  if (missing.length === 0) {
    return [];
  }

  const listed: string = missing
    .slice(0, thinBeatListLimit)
    .map((text) => `«${shortBeat(text)}»`)
    .join('·');
  return [
    {
      kind: 'missing-beats',
      detail: `사건 ${listed}${missing.length > thinBeatListLimit ? ` 외 ${missing.length - thinBeatListLimit}개` : ''}이 뼈대에 없습니다. 사건 목록의 사건을 순서대로 빠짐없이 담으세요`,
    },
  ];
}

export function reversedBeatsViolation(reversed: readonly string[]): SectionViolation[] {
  if (reversed.length === 0) {
    return [];
  }

  const listed: string = reversed
    .slice(0, thinBeatListLimit)
    .map((text) => `«${shortBeat(text)}»`)
    .join('·');
  return [
    {
      kind: 'reversed-beats',
      detail: `사건 ${listed}${reversed.length > thinBeatListLimit ? ` 외 ${reversed.length - thinBeatListLimit}개` : ''}이 뼈대에서 거꾸로 벌어집니다. 누가 무엇을 하고 무엇이 드러나는지를 사건 목록대로 쓰세요`,
    },
  ];
}

export function shortBeat(text: string): string {
  return text.length > 24 ? `${text.slice(0, 24)}…` : text;
}

export function skeletonTargetLength(
  styleDirective: StyleDirective | undefined,
  skeletonRatio: number,
): number | undefined {
  const target: number | undefined = styleDirective?.targetWordCount;
  return target === undefined ? undefined : Math.round(target * skeletonRatio);
}

export function skeletonWarningLabel(call: string, retries: number): string {
  return retries > 0 ? `${call} (재시도 ${retries}회 뒤 채택한 판)` : call;
}

export const thinBeatListLimit: number = 6;

export function thinDialogueReasons(
  skeleton: string,
  violations: readonly SectionViolation[],
  breakPlan: SceneBreakPlan | undefined,
  beats: readonly SceneBeat[],
  tuning: ResolvedSceneGenerationTuning,
): string[] {
  if (breakPlan === undefined || !violations.some((violation) => violation.kind === 'too-short')) {
    return [];
  }

  const thin: string[] = findThinDialogueBeats(
    skeleton,
    breakPlan,
    beats,
    tuning.skeletonThinDialogueTurns,
  );
  if (thin.length === 0) {
    return [];
  }

  const listed: string = thin
    .slice(0, thinBeatListLimit)
    .map((text) => `«${text}»`)
    .join('·');
  return [
    `사건 ${listed}${thin.length > thinBeatListLimit ? ` 외 ${thin.length - thinBeatListLimit}개` : ''}의 대화가 짧습니다. 이 사건들은 각각 ${tuning.skeletonRequestedDialogueTurns}턴 이상 밀고 당기게 늘리세요`,
  ];
}

export function validatePlannedSceneBreaks(
  skeleton: string,
  breakPlan: SceneBreakPlan | undefined,
  segmentNumbers?: readonly number[],
): SectionViolation[] {
  if (breakPlan === undefined) {
    return [];
  }

  const missingMarkers: number = countMissingSegmentMarkers(
    skeleton,
    segmentNumbers ?? breakPlan.segments.map((_, index) => index + 1),
  );
  return missingMarkers === 0
    ? []
    : [
        {
          kind: 'scene-breaks',
          detail: `⟪대목 n⟫ 표식 ${missingMarkers}개가 빠져 그 대목이 앞 대목에 붙었습니다. 사건 목록의 ⟪대목⟫ 줄을 모두 그 자리에 옮겨 적으세요`,
        },
      ];
}

export function weighViolations(
  violations: readonly SectionViolation[],
  weights: ResolvedSceneGenerationTuning['violationWeights'],
): number {
  return violations.reduce((total, violation) => total + weights[violation.kind], 0);
}
