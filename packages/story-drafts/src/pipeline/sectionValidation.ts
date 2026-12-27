import {
  type AddressSubstitution,
  type CatchphraseBudget,
  type CatchphraseCount,
  countCatchphrase,
  countCatchphrases,
  findEarlyAddressTermsInLines,
  findKinshipAddressSubstitutions,
  findWithheldAddressTermsUsed,
  listBudgetedCatchphrases,
  sumCatchphraseCounts,
} from '@storyboard/story-model';
import {
  characterMatchTokens,
  findForeignScriptSpans,
  type CharacterCard,
  type ForeignScriptSpan,
} from '@storyboard/story-format';
import { findBrokenHangulSpans, type BrokenHangulSpan } from '#drafts/pipeline/brokenHangul';

import { findClockSentences, findCopiedBeatTimes } from '#drafts/pipeline/clockSentences';
import { resolveSceneGenerationTuning } from '#drafts/pipeline/sceneGenerationTuning';
import type {
  ResolvedSceneGenerationTuning,
  SceneGenerationTuningInput,
  SectionViolationKind,
} from '#drafts/pipeline/sceneGenerationTuning';
import { SCENE_BREAK_LINE } from '#drafts/pipeline/sectionPlanning';
import { findSeamRepeat } from '#drafts/pipeline/seamRepeats';
import {
  findOverusedSentenceFrames,
  type SentenceFrameBudget,
  type SentenceFrameCount,
} from '#drafts/pipeline/sentenceFrames';

interface LineSpan {
  line: string;
  skeletonStart: number;
  skeletonEnd: number;
  expandedStart: number;
  expandedEnd: number;
}

function detectCanonicalCast(text: string, characters: readonly CharacterCard[]): Set<string> {
  const canonical: Set<string> = new Set<string>();

  for (const card of characters) {
    if (characterMatchTokens(card).some((token) => text.includes(token))) {
      canonical.add(card.name);
    }
  }

  return canonical;
}

export interface SectionViolation {
  readonly kind: SectionViolationKind;
  readonly detail: string;
  readonly isAtSeam?: boolean;
}

const kindsFixedByParagraph: ReadonlySet<SectionViolationKind> = new Set<SectionViolationKind>([
  'place',
  'foreign-script',
  'broken-hangul',
  'catchphrase',
  'sentence-frame',
  'clock-sentence',
  'address',
]);

export function canFixByParagraph(violations: readonly SectionViolation[]): boolean {
  return (
    violations.length > 0 &&
    violations.every(
      (violation) => violation.isAtSeam === true || kindsFixedByParagraph.has(violation.kind),
    )
  );
}

export function canFillByParagraph(violations: readonly SectionViolation[]): boolean {
  const otherViolations: readonly SectionViolation[] = violations.filter(
    (violation) => violation.kind !== 'too-short',
  );
  const isTooShort: boolean = otherViolations.length < violations.length;

  return isTooShort && (otherViolations.length === 0 || canFixByParagraph(otherViolations));
}

export function violationKindsOf(
  violations: readonly SectionViolation[],
): readonly SectionViolationKind[] {
  return [...new Set(violations.map((violation) => violation.kind))];
}

const spaceNouns: readonly string[] = [
  '서재',
  '침실',
  '안방',
  '작은방',
  '거실',
  '부엌',
  '주방',
  '식당',
  '욕실',
  '화장실',
  '현관',
  '베란다',
  '발코니',
  '테라스',
  '옥상',
  '마당',
  '정원',
  '복도',
  '계단',
  '다락',
  '창고',
  '지하',
  '차고',
  '엘리베이터',
  '사무실',
  '교실',
  '카페',
  '편의점',
  '골목',
];

const recapPhrasePattern: RegExp = /아까/g;

export function countRecapPhrases(text: string): number {
  return [...text.matchAll(recapPhrasePattern)].length;
}

export function findPlacesOffCoordinates(input: {
  readonly expanded: string;
  readonly section: string;
  readonly sectionPlaces: readonly string[];
  readonly backgroundFacts?: readonly string[];
}): string[] {
  if (input.sectionPlaces.length === 0) {
    return [];
  }

  const allowed: string = [
    input.section,
    ...input.sectionPlaces,
    ...(input.backgroundFacts ?? []),
  ].join('\n');

  return spaceNouns.filter(
    (noun) => namesASpaceIn(input.expanded, noun) && !allowed.includes(noun),
  );
}

const noHangulSyllableBefore: string = '(?<![가-힣])';
const noWordForTheMindBefore: string =
  '(?<!(?:머릿속|마음속|가슴속|기억|마음|생각)(?:의)?\\s+)';
const nounParticleAfter: string = '(?=에|로|의|를|가|까지|문)';
const spaceNounsSpelledLikeAVerb: ReadonlySet<string> = new Set<string>(['차고']);

function namesASpaceIn(text: string, noun: string): boolean {
  const requiredAfter: string = spaceNounsSpelledLikeAVerb.has(noun) ? nounParticleAfter : '';
  const spacePattern: RegExp = new RegExp(
    `${noHangulSyllableBefore}${noWordForTheMindBefore}${noun}${requiredAfter}`,
  );

  return spacePattern.test(text);
}

const quotedDialoguePatterns: Map<number, RegExp> = new Map<number, RegExp>();

export function quotedDialoguePatternFor(minimumQuotedLength: number): RegExp {
  const cached: RegExp | undefined = quotedDialoguePatterns.get(minimumQuotedLength);
  if (cached) {
    return cached;
  }

  const pattern: RegExp = new RegExp(`[“"]([^”"\\n]{${minimumQuotedLength},})[”"]`, 'g');
  quotedDialoguePatterns.set(minimumQuotedLength, pattern);
  return pattern;
}

function isDialoguePreserved(
  line: string,
  candidates: readonly string[],
  preservedRatio: number,
  splitLimit: number,
): boolean {
  for (let start: number = 0; start < candidates.length; start += 1) {
    let joined: string = '';

    for (
      let width: number = 0;
      width < splitLimit && start + width < candidates.length;
      width += 1
    ) {
      joined =
        width === 0 ? (candidates[start] as string) : `${joined} ${candidates[start + width]}`;

      if (similarityRatio(line, joined) >= preservedRatio) {
        return true;
      }
    }
  }

  return false;
}

function similarityRatio(left: string, right: string): number {
  if (left.length === 0 || right.length === 0) {
    return left.length === right.length ? 1 : 0;
  }

  return (2 * matchedLength(left, right)) / (left.length + right.length);
}

function matchedLength(left: string, right: string): number {
  const previous: number[] = new Array<number>(right.length + 1).fill(0);
  const current: number[] = new Array<number>(right.length + 1).fill(0);

  for (let i: number = 1; i <= left.length; i += 1) {
    for (let j: number = 1; j <= right.length; j += 1) {
      current[j] =
        left[i - 1] === right[j - 1]
          ? (previous[j - 1] as number) + 1
          : Math.max(previous[j] as number, current[j - 1] as number);
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length] as number;
}

function withoutWhitespace(text: string): string {
  return text.replace(/\s/g, '');
}

function countCharsRepeatedFrom(neighbour: string, expanded: string, window: number): number {
  const finished: string = withoutWhitespace(neighbour);
  const written: string = withoutWhitespace(expanded);
  let repeated: number = 0;

  for (let start: number = 0; start + window <= finished.length; start += window) {
    if (written.includes(finished.slice(start, start + window))) {
      repeated += window;
    }
  }

  return repeated;
}

function dialogueLinesOf(text: string, tuning: ResolvedSceneGenerationTuning): string[] {
  return [...text.matchAll(quotedDialoguePatternFor(tuning.dialogueMinimumQuotedLength))]
    .map((match) => (match[1] ?? '').replace(/\s/g, ''))
    .filter((line) => line.length >= tuning.dialogueMinimumLineLength);
}

export function findRepeatedDialogueRunBetween(
  first: string,
  second: string,
  tuning?: SceneGenerationTuningInput,
): number {
  const resolved: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(tuning);
  const left: string[] = dialogueLinesOf(first, resolved);
  const right: string[] = dialogueLinesOf(second, resolved);
  let longest: number = 0;

  for (let i: number = 0; i < left.length; i += 1) {
    for (let j: number = 0; j < right.length; j += 1) {
      let run: number = 0;

      while (i + run < left.length && j + run < right.length && left[i + run] === right[j + run]) {
        run += 1;
      }

      longest = Math.max(longest, run);
    }
  }

  return longest;
}

export function findRepeatedDialogueRun(text: string, tuning?: SceneGenerationTuningInput): number {
  const lines: string[] = dialogueLinesOf(text, resolveSceneGenerationTuning(tuning));
  let longest: number = 0;

  for (let first: number = 0; first < lines.length; first += 1) {
    for (let second: number = first + 1; second < lines.length; second += 1) {
      let run: number = 0;

      while (
        second + run < lines.length &&
        lines[first + run] !== undefined &&
        lines[first + run] === lines[second + run]
      ) {
        run += 1;
      }

      longest = Math.max(longest, run);
    }
  }

  return longest;
}

export function validateSceneSkeleton(
  skeleton: string,
  targetLength?: number,
  tuning?: SceneGenerationTuningInput,
): SectionViolation[] {
  const resolved: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(tuning);
  const violations: SectionViolation[] = [];
  const run: number = findRepeatedDialogueRun(skeleton, tuning);

  if (run >= resolved.dialogueRepeatedRunLimit) {
    violations.push({
      kind: 'repeats-previous',
      detail: `같은 대사 ${run}개가 순서까지 같게 두 번 나옵니다. 각 사건은 한 번만 쓰세요`,
    });
  }

  if (
    targetLength !== undefined &&
    skeleton.length < targetLength * resolved.skeletonMinimumLengthRatio
  ) {
    violations.push({
      kind: 'too-short',
      detail: `뼈대가 목표 ${targetLength.toLocaleString()}자의 ${Math.round(resolved.skeletonMinimumLengthRatio * 100)}%에 못 미칩니다 (${skeleton.length.toLocaleString()}자, ${Math.round((skeleton.length / targetLength) * 100)}%). 묘사를 더하지 말고 사건을 단계로 쪼개고 주고받는 말을 여러 턴으로 늘리세요`,
    });
  }

  return violations;
}

function countBreakLines(text: string): number {
  return text.split('\n').filter((line) => line.trim() === SCENE_BREAK_LINE).length;
}

interface ExpandedSectionInput {
  readonly skeleton: string;
  readonly section: string;
  readonly expanded: string;
  readonly characters: readonly CharacterCard[];
  readonly targetLength: number;
  readonly canStayShort?: boolean;
  readonly previousSection?: string;
  readonly nextSection?: string;
  readonly sectionPlaces?: readonly string[];
  readonly backgroundFacts?: readonly string[];
  readonly catchphraseBudgets?: readonly CatchphraseBudget[];
  readonly sentenceFrameBudget?: SentenceFrameBudget;
  readonly withheldAddressTerms?: readonly string[];
  readonly beatTimes?: readonly string[];
  readonly dialoguePreservedRatio?: number;
  readonly paddingParagraphRatio?: number;
  readonly tuning?: SceneGenerationTuningInput;
}

interface SectionCheckContext {
  readonly tuning: ResolvedSceneGenerationTuning;
  readonly preservedRatio: number;
  readonly paddingRatio: number;
}

type SectionCheck = (
  input: ExpandedSectionInput,
  context: SectionCheckContext,
) => SectionViolation[];

function resolveSectionCheckContext(input: ExpandedSectionInput): SectionCheckContext {
  const tuning: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(input.tuning);

  return {
    tuning,
    preservedRatio: input.dialoguePreservedRatio ?? tuning.dialoguePreservedRatio,
    paddingRatio: input.paddingParagraphRatio ?? tuning.paddingParagraphRatio,
  };
}

function checkAddedCast(input: ExpandedSectionInput): SectionViolation[] {
  const inSkeleton: Set<string> = detectCanonicalCast(input.skeleton, input.characters);
  const added: string[] = [...detectCanonicalCast(input.expanded, input.characters)].filter(
    (name) => !inSkeleton.has(name),
  );

  if (added.length === 0) {
    return [];
  }

  return [
    {
      kind: 'cast',
      detail: `뼈대에 없는 인물이 등장합니다 (${added.join(', ')})`,
    },
  ];
}

function checkOffCoordinatePlaces(input: ExpandedSectionInput): SectionViolation[] {
  const offPlaces: string[] = findPlacesOffCoordinates({
    expanded: input.expanded,
    section: input.section,
    sectionPlaces: input.sectionPlaces ?? [],
    ...(input.backgroundFacts === undefined ? {} : { backgroundFacts: input.backgroundFacts }),
  });
  if (offPlaces.length === 0) {
    return [];
  }

  return [
    {
      kind: 'place',
      detail: `좌표와 공간 사실에 없는 공간을 세웠습니다 (${offPlaces.join(', ')}). 이번 구간의 비트 좌표가 가리키는 자리 안에서 쓰세요`,
    },
  ];
}

function checkForeignScript(input: ExpandedSectionInput): SectionViolation[] {
  const foreign: ForeignScriptSpan[] = findForeignScriptSpans(input.expanded);
  if (foreign.length === 0) {
    return [];
  }

  return [
    {
      kind: 'foreign-script',
      detail: `외국 문자가 섞였습니다 (${foreign.map((span) => `"${span.text}"`).join(', ')})`,
    },
  ];
}

function checkBrokenHangul(input: ExpandedSectionInput): SectionViolation[] {
  const broken: BrokenHangulSpan[] = findBrokenHangulSpans(input.expanded);
  if (broken.length === 0) {
    return [];
  }

  return [
    {
      kind: 'broken-hangul',
      detail: `한글 자모가 홀로 떨어져 글자가 깨졌습니다 (${broken.map((span) => `"${span.excerpt}"`).join(', ')}). 온전한 글자로 쓰세요`,
    },
  ];
}

interface CatchphraseAllowance {
  readonly budget: CatchphraseBudget;
  readonly allowed: number;
  readonly scope: string;
}

function catchphraseOverrun(text: string, allowance: CatchphraseAllowance): SectionViolation[] {
  const { budget, allowed, scope } = allowance;
  const written: CatchphraseCount[] = countCatchphrases(text, budget.phrases);
  const writtenTotal: number = sumCatchphraseCounts(written);
  if (writtenTotal <= allowed) {
    return [];
  }

  return [
    {
      kind: 'catchphrase',
      detail: `${budget.characterName}의 입버릇을 ${writtenTotal}번 썼습니다 (${scope} ${allowed}번까지: ${written.map((entry) => `«${entry.phrase}» ${entry.count}번`).join(', ')}). 넘친 자리는 입버릇 없이 그 뜻을 다른 말로 쓰세요`,
    },
  ];
}

export function findSkeletonCatchphraseOverruns(
  skeleton: string,
  budgets: readonly CatchphraseBudget[],
): SectionViolation[] {
  return budgets.flatMap((budget) =>
    catchphraseOverrun(skeleton, { budget, allowed: budget.limit, scope: '이번 사건들' }),
  );
}

function checkCatchphraseBudget(
  input: ExpandedSectionInput,
  budget: CatchphraseBudget,
): SectionViolation[] {
  const inSection: number = sumCatchphraseCounts(countCatchphrases(input.section, budget.phrases));
  const allowed: number = Math.max(budget.limit, inSection);

  return catchphraseOverrun(input.expanded, { budget, allowed, scope: '이번 구간' });
}

function checkCatchphraseBudgets(input: ExpandedSectionInput): SectionViolation[] {
  return (input.catchphraseBudgets ?? []).flatMap((budget) =>
    checkCatchphraseBudget(input, budget),
  );
}

function checkSentenceFrameBudget(input: ExpandedSectionInput): SectionViolation[] {
  if (input.sentenceFrameBudget === undefined) {
    return [];
  }

  const overused: SentenceFrameCount[] = findOverusedSentenceFrames({
    expanded: input.expanded,
    section: input.section,
    budget: input.sentenceFrameBudget,
  });
  if (overused.length === 0) {
    return [];
  }

  return [
    {
      kind: 'sentence-frame',
      detail: `서술에서 같은 틀을 되풀이했습니다 (${overused.map((entry) => `«${entry.frame}» ${entry.count}번`).join(', ')}; 이번 구간 각각 ${input.sentenceFrameBudget.limit}번까지). 넘친 자리는 그 틀 없이 인물의 행동이나 감각으로 쓰세요`,
    },
  ];
}

const quotedClockSentenceLimit: number = 4;

export function findClockSentenceViolations(input: {
  readonly text: string;
  readonly beatTimes: readonly string[];
  readonly tuning: ResolvedSceneGenerationTuning;
}): SectionViolation[] {
  const copied: string[] = findCopiedBeatTimes(input.text, input.beatTimes);
  const sentences: string[] = findClockSentences(input.text, input.beatTimes);
  const limit: number = input.tuning.clockSentenceLimit;
  const violations: SectionViolation[] = [];

  if (copied.length > 0) {
    violations.push({
      kind: 'clock-sentence',
      detail: `사건 좌표의 시각을 본문에 그대로 옮겨 적었습니다 (${copied.map((time) => `«${time}»`).join(', ')}). 그 말을 지우고 시간이 흐른 것을 빛·소리·사람의 움직임으로 보이세요`,
    });
  }
  if (sentences.length > limit) {
    const quoted: string = sentences
      .slice(0, quotedClockSentenceLimit)
      .map((sentence) => `«${sentence}»`)
      .join(', ');
    violations.push({
      kind: 'clock-sentence',
      detail: `시계 시각을 알리는 문장을 ${sentences.length}번 썼습니다 (${limit}번까지: ${quoted}${sentences.length > quotedClockSentenceLimit ? ` 외 ${sentences.length - quotedClockSentenceLimit}건` : ''}). 그 문장들을 지우고 시간이 흐른 것을 빛·소리·사람의 움직임이나 앞 사건과의 간격으로 보이세요`,
    });
  }

  return violations;
}

function checkClockSentences(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  return findClockSentenceViolations({
    text: input.expanded,
    beatTimes: input.beatTimes ?? [],
    tuning: context.tuning,
  });
}

function checkAddressTerms(input: ExpandedSectionInput): SectionViolation[] {
  const early: string[] = findWithheldAddressTermsUsed(
    input.expanded,
    input.withheldAddressTerms ?? [],
  );
  const substituted: AddressSubstitution[] = findKinshipAddressSubstitutions({
    expanded: input.expanded,
    section: input.section,
    characters: input.characters,
  });
  const violations: SectionViolation[] = [];

  if (early.length > 0) {
    violations.push({
      kind: 'address',
      detail: `뒤 비트에서 처음 붙는 호칭을 앞당겨 썼습니다 (${early.map((term) => `«${term}»`).join(', ')}). 이번 구간에서는 이름이나 다른 말로 부르세요`,
    });
  }
  if (substituted.length > 0) {
    violations.push({
      kind: 'address',
      detail: `카드가 정한 호칭을 바꿔 썼습니다 (${substituted.map((entry) => `«${entry.written}» 대신 «${entry.expected}»`).join(', ')}). 대사에서는 카드의 호칭으로 부르세요`,
    });
  }

  return violations;
}

function collectSeamIgnoredPhrases(characters: readonly CharacterCard[]): string[] {
  return characters.flatMap((card) => [
    ...characterMatchTokens(card),
    ...(card.catchphrases ?? []),
  ]);
}

interface SeamTexts {
  readonly previousText: string | undefined;
  readonly text: string | undefined;
  readonly characters: readonly CharacterCard[];
  readonly carriedText?: string;
  readonly tuning: ResolvedSceneGenerationTuning;
}

function findUncarriedSeamRepeat(input: SeamTexts): string | undefined {
  if (input.previousText === undefined || input.text === undefined) {
    return undefined;
  }

  const repeated: string | undefined = findSeamRepeat(input.previousText, input.text, {
    windowChars: input.tuning.seamWindowChars,
    minimumRunWords: input.tuning.seamMinimumRunWords,
    ignoredPhrases: collectSeamIgnoredPhrases(input.characters),
  });
  const isCarriedOver: boolean =
    repeated !== undefined &&
    input.carriedText !== undefined &&
    input.carriedText.includes(repeated);

  return isCarriedOver ? undefined : repeated;
}

export function findSeamRepeatViolations(input: SeamTexts): SectionViolation[] {
  const repeated: string | undefined = findUncarriedSeamRepeat(input);
  if (repeated === undefined) {
    return [];
  }

  return [
    {
      kind: 'repeats-previous',
      detail: `앞에서 끝난 대목을 이음매에서 다시 썼습니다 («${repeated}»). 앞 대목이 끝난 다음 순간부터 이어 쓰고, 이미 한 이동이나 준비는 되풀이하지 마세요`,
      isAtSeam: true,
    },
  ];
}

function checkSeamRepeat(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  return findSeamRepeatViolations({
    previousText: input.previousSection,
    text: input.expanded,
    characters: input.characters,
    carriedText: input.section,
    tuning: context.tuning,
  });
}

function checkNextSeamRepeat(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  const repeated: string | undefined = findUncarriedSeamRepeat({
    previousText: input.expanded,
    text: input.nextSection,
    characters: input.characters,
    carriedText: input.section,
    tuning: context.tuning,
  });
  if (repeated === undefined) {
    return [];
  }

  return [
    {
      kind: 'repeats-previous',
      detail: `다음 구간의 첫머리에 있는 말을 이번 구간의 끝에서 먼저 썼습니다 («${repeated}»). 다음 구간은 이미 완성됐으니 그 앞에서 끝내고 같은 말을 쓰지 마세요`,
      isAtSeam: true,
    },
  ];
}

function checkLostDialogue(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  const { tuning, preservedRatio }: SectionCheckContext = context;
  const quoted: RegExp = quotedDialoguePatternFor(tuning.dialogueMinimumQuotedLength);
  const expandedLines: string[] = [...input.expanded.matchAll(quoted)].map((match) =>
    (match[1] ?? '').trim(),
  );
  const lost: string[] = [...input.section.matchAll(quoted)]
    .map((match) => (match[1] ?? '').trim())
    .filter(
      (line) =>
        line.length >= tuning.dialogueMinimumLineLength &&
        !isDialoguePreserved(line, expandedLines, preservedRatio, tuning.dialogueSplitLimit),
    );

  if (lost.length === 0) {
    return [];
  }

  return [
    {
      kind: 'lost-dialogue',
      detail: `뼈대의 대사가 사라졌습니다 ("${lost[0] as string}"${lost.length > 1 ? ` 외 ${lost.length - 1}건` : ''})`,
    },
  ];
}

function checkSceneBreakCount(input: ExpandedSectionInput): SectionViolation[] {
  const skeletonBreaks: number = countBreakLines(input.section);
  const expandedBreaks: number = countBreakLines(input.expanded);
  if (skeletonBreaks === expandedBreaks) {
    return [];
  }

  return [
    {
      kind: 'scene-breaks',
      detail: `뼈대 조각의 장면 전환(---) ${skeletonBreaks}개가 ${expandedBreaks}개가 됐습니다. 단독 줄 --- 를 뼈대와 같은 자리에 같은 수만큼 두세요`,
    },
  ];
}

function checkSectionLength(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  const isTooShort: boolean =
    input.canStayShort !== true &&
    input.expanded.length < input.targetLength * context.tuning.sectionMinimumLengthRatio;
  if (!isTooShort) {
    return [];
  }

  return [
    {
      kind: 'too-short',
      detail: `목표 ${input.targetLength.toLocaleString()}자에 크게 못 미칩니다 (${input.expanded.length.toLocaleString()}자). 사건 사이에 시점 인물의 반응·해석과 행동을 서술자의 목소리로 더 쓰되 이미 쓴 문장을 되풀이하지 말고, 카드와 뼈대에 없는 신상이나 과거사를 지어내 채우지도 마세요`,
    },
  ];
}

function checkRunAheadDialogue(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  const ranAhead: string[] = findRunAheadDialogue(
    input.skeleton,
    input.section,
    input.expanded,
    context.tuning,
  );
  if (ranAhead.length === 0) {
    return [];
  }

  return [
    {
      kind: 'runs-ahead',
      detail: `다음 구간의 대사를 미리 썼습니다 ("${ranAhead[0] as string}"${ranAhead.length > 1 ? ` 외 ${ranAhead.length - 1}건` : ''}). [이번 구간]의 마지막 문장에서 멈추세요`,
    },
  ];
}

interface FinishedNeighbour {
  readonly name: string;
  readonly text: string;
}

function listFinishedNeighbours(input: ExpandedSectionInput): FinishedNeighbour[] {
  return [
    ...(input.previousSection === undefined
      ? []
      : [{ name: '직전 구간', text: input.previousSection }]),
    ...(input.nextSection === undefined ? [] : [{ name: '다음 구간', text: input.nextSection }]),
  ];
}

function checkRepeatedNeighbourText(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  return listFinishedNeighbours(input).flatMap((neighbour): SectionViolation[] => {
    const repeated: number = countCharsRepeatedFrom(
      neighbour.text,
      input.expanded,
      context.tuning.sectionRepeatedRunWindow,
    );
    const isRepeated: boolean = repeated >= context.tuning.sectionRepeatedRunLimit;
    if (!isRepeated) {
      return [];
    }

    return [
      {
        kind: 'repeats-previous',
        detail: `${neighbour.name}을 약 ${repeated.toLocaleString()}자 다시 썼습니다. 이번 구간의 사건만 쓰세요`,
      },
    ];
  });
}

function checkRepeatedNeighbourDialogue(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  return listFinishedNeighbours(input).flatMap((neighbour): SectionViolation[] => {
    const repeatedDialogue: number = findRepeatedDialogueRunBetween(
      neighbour.text,
      input.expanded,
      input.tuning,
    );
    const isRepeated: boolean = repeatedDialogue >= context.tuning.dialogueRepeatedRunLimit;
    if (!isRepeated) {
      return [];
    }

    return [
      {
        kind: 'repeats-previous',
        detail: `${neighbour.name}의 대사 ${repeatedDialogue}개를 순서까지 같게 다시 썼습니다. 이번 구간의 사건만 쓰세요`,
      },
    ];
  });
}

function checkPaddingRepetition(
  input: ExpandedSectionInput,
  context: SectionCheckContext,
): SectionViolation[] {
  const padding: string | undefined = findPaddingRepetition(
    input.section,
    input.expanded,
    listFinishedNeighbours(input).map((neighbour) => neighbour.text),
    context.paddingRatio,
    context.tuning,
  );

  return padding === undefined ? [] : [{ kind: 'repetition', detail: padding }];
}

const sectionChecks: readonly SectionCheck[] = [
  checkAddedCast,
  checkOffCoordinatePlaces,
  checkForeignScript,
  checkBrokenHangul,
  checkCatchphraseBudgets,
  checkSentenceFrameBudget,
  checkClockSentences,
  checkAddressTerms,
  checkLostDialogue,
  checkSceneBreakCount,
  checkSectionLength,
  checkRunAheadDialogue,
  checkRepeatedNeighbourText,
  checkRepeatedNeighbourDialogue,
  checkSeamRepeat,
  checkNextSeamRepeat,
  checkPaddingRepetition,
];

export function validateExpandedSection(input: ExpandedSectionInput): SectionViolation[] {
  const context: SectionCheckContext = resolveSectionCheckContext(input);

  return sectionChecks.flatMap((check: SectionCheck): SectionViolation[] => check(input, context));
}

function findPaddingRepetition(
  section: string,
  expanded: string,
  neighbours: readonly string[],
  paddingRatio: number,
  tuning: ResolvedSceneGenerationTuning,
): string | undefined {
  const repeatedLine: string | undefined = findRepeatedDialogueLine(
    section,
    expanded,
    neighbours,
    tuning,
  );
  if (repeatedLine !== undefined) {
    return `같은 대사를 두 번 썼습니다 ("${repeatedLine}"). 분량이 모자라도 이미 쓴 대사를 되풀이하지 마세요`;
  }

  const repeatedParagraph: string | undefined = findNearDuplicateParagraph(
    expanded,
    neighbours,
    paddingRatio,
    tuning,
  );
  if (repeatedParagraph !== undefined) {
    return `같은 내용의 문단을 되풀이했습니다 ("${repeatedParagraph.slice(0, 30)}…"). 채울 재료가 없으면 짧게 끝내세요`;
  }

  return undefined;
}

function countOccurrences(lines: readonly string[]): Map<string, number> {
  const counts: Map<string, number> = new Map<string, number>();

  for (const line of lines) {
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }

  return counts;
}

function findRepeatedDialogueLine(
  section: string,
  expanded: string,
  neighbours: readonly string[],
  tuning: ResolvedSceneGenerationTuning,
): string | undefined {
  const allowed: Map<string, number> = countOccurrences(dialogueLinesOf(section, tuning));
  const written: string[] = dialogueLinesOf(expanded, tuning);
  const writtenCounts: Map<string, number> = countOccurrences(written);
  const finished: Set<string> = new Set(
    neighbours.flatMap((neighbour) => dialogueLinesOf(neighbour, tuning)),
  );

  for (const line of written) {
    const count: number = writtenCounts.get(line) ?? 0;
    const permitted: number = allowed.get(line) ?? 0;

    if (count > Math.max(1, permitted) || (permitted === 0 && finished.has(line))) {
      return line;
    }
  }

  return undefined;
}

function narrationParagraphsOf(text: string, tuning: ResolvedSceneGenerationTuning): string[] {
  const quoted: RegExp = quotedDialoguePatternFor(tuning.dialogueMinimumQuotedLength);

  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(quoted, '').replace(/\s+/g, ' ').trim())
    .filter((paragraph) => paragraph.length >= tuning.paddingParagraphMinimumLength);
}

function findNearDuplicateParagraph(
  expanded: string,
  neighbours: readonly string[],
  paddingRatio: number,
  tuning: ResolvedSceneGenerationTuning,
): string | undefined {
  const paragraphs: string[] = narrationParagraphsOf(expanded, tuning);
  const finished: string[] = neighbours.flatMap((neighbour) =>
    narrationParagraphsOf(neighbour, tuning),
  );

  for (let index: number = 0; index < paragraphs.length; index += 1) {
    const paragraph: string = paragraphs[index] as string;
    const candidates: string[] = [...finished, ...paragraphs.slice(0, index)];

    if (candidates.some((other) => similarityRatio(paragraph, other) >= paddingRatio)) {
      return paragraph;
    }
  }

  return undefined;
}

function countDialogueTurns(text: string, tuning: ResolvedSceneGenerationTuning): number {
  return [...text.matchAll(quotedDialoguePatternFor(tuning.dialogueMinimumQuotedLength))].length;
}

function findAddedForeignScriptSpans(skeleton: string, polished: string): ForeignScriptSpan[] {
  const alreadyInSkeleton: Set<string> = new Set<string>(
    findForeignScriptSpans(skeleton).map((span) => span.text),
  );

  return findForeignScriptSpans(polished).filter((span) => !alreadyInSkeleton.has(span.text));
}

export function validatePolishedSkeleton(input: {
  readonly skeleton: string;
  readonly polished: string;
  readonly characters: readonly CharacterCard[];
  readonly lengthLimit: number;
  readonly tuning?: SceneGenerationTuningInput;
}): SectionViolation[] {
  const resolved: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(input.tuning);
  const violations: SectionViolation[] = [];

  const before: Set<string> = detectCanonicalCast(input.skeleton, input.characters);
  const added: string[] = [...detectCanonicalCast(input.polished, input.characters)].filter(
    (name) => !before.has(name),
  );

  if (added.length > 0) {
    violations.push({
      kind: 'cast',
      detail: `뼈대에 없는 인물이 등장합니다 (${added.join(', ')})`,
    });
  }

  const foreign: ForeignScriptSpan[] = findAddedForeignScriptSpans(input.skeleton, input.polished);
  if (foreign.length > 0) {
    violations.push({
      kind: 'foreign-script',
      detail: `외국 문자가 섞였습니다 (${foreign.map((span) => `"${span.text}"`).join(', ')})`,
    });
  }

  const turnDelta: number =
    countDialogueTurns(input.polished, resolved) - countDialogueTurns(input.skeleton, resolved);
  if (turnDelta !== 0) {
    violations.push({
      kind: 'dialogue-count',
      detail:
        turnDelta > 0
          ? `뼈대에 없던 대사가 ${turnDelta}개 늘었습니다`
          : `뼈대의 대사 ${-turnDelta}개가 사라졌습니다`,
    });
  }

  if (input.polished.length > input.lengthLimit) {
    violations.push({
      kind: 'too-long',
      detail: `뼈대의 두 배를 넘겼습니다 (${input.polished.length.toLocaleString()}자)`,
    });
  }

  return violations;
}

export function findPolishedLineViolations(input: {
  readonly skeleton: string;
  readonly lines: ReadonlyMap<number, string>;
  readonly characters: readonly CharacterCard[];
  readonly tuning?: SceneGenerationTuningInput;
  readonly lineEnds?: ReadonlyMap<number, number>;
  readonly coinedAddressTerms?: readonly string[];
}): Map<number, SectionViolation[]> {
  const resolved: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(input.tuning);
  const earlyAddressTermsByLine: Map<number, string[]> = findEarlyAddressTermsInLines({
    skeleton: input.skeleton,
    lineEnds: input.lineEnds ?? new Map<number, number>(),
    rewrittenLines: input.lines,
    terms: input.coinedAddressTerms ?? [],
  });
  const skeletonCast: Set<string> = detectCanonicalCast(input.skeleton, input.characters);
  const violationsByIndex: Map<number, SectionViolation[]> = new Map<number, SectionViolation[]>();

  for (const [index, line] of input.lines) {
    const violations: SectionViolation[] = [];

    if (countDialogueTurns(`“${line}”`, resolved) !== 1) {
      violations.push({
        kind: 'dialogue-count',
        detail: `⟨${index}⟩이 ${resolved.dialogueMinimumQuotedLength}자보다 짧아져 대사로 세어지지 않습니다`,
      });
    }

    const added: string[] = [...detectCanonicalCast(line, input.characters)].filter(
      (name) => !skeletonCast.has(name),
    );
    if (added.length > 0) {
      violations.push({
        kind: 'cast',
        detail: `⟨${index}⟩에 뼈대에 없는 인물이 나옵니다 (${added.join(', ')})`,
      });
    }

    const foreign: ForeignScriptSpan[] = findAddedForeignScriptSpans(input.skeleton, line);
    if (foreign.length > 0) {
      violations.push({
        kind: 'foreign-script',
        detail: `⟨${index}⟩에 외국 문자가 섞였습니다 (${foreign.map((span) => `"${span.text}"`).join(', ')})`,
      });
    }

    const earlyAddressTerms: string[] = earlyAddressTermsByLine.get(index) ?? [];
    if (earlyAddressTerms.length > 0) {
      violations.push({
        kind: 'address',
        detail: `⟨${index}⟩에 뒤 비트에서 처음 붙는 호칭을 앞당겨 썼습니다 (${earlyAddressTerms.map((term) => `«${term}»`).join(', ')}). 이름이나 다른 말로 부르세요`,
      });
    }

    if (violations.length > 0) {
      violationsByIndex.set(index, violations);
    }
  }

  return violationsByIndex;
}

export function findCatchphraseOveruse(input: {
  readonly text: string;
  readonly characters: readonly CharacterCard[];
  readonly beatCount: number;
  readonly tuning?: SceneGenerationTuningInput;
}): string[] {
  if (input.beatCount === 0) {
    return [];
  }

  const limit: number =
    input.beatCount * resolveSceneGenerationTuning(input.tuning).catchphrasePerBeatLimit;
  const warnings: string[] = [];

  for (const character of input.characters) {
    const counts: CatchphraseCount[] = listBudgetedCatchphrases(character)
      .map((phrase) => ({ phrase, count: countCatchphrase(input.text, phrase) }))
      .filter((entry) => entry.count > 0);
    const total: number = counts.reduce((sum, entry) => sum + entry.count, 0);

    if (total > limit) {
      warnings.push(
        `${character.name}의 입버릇이 ${total}회 나옵니다 (비트 ${input.beatCount}개, 상한 ${limit}회): ${counts.map((entry) => `"${entry.phrase}" ${entry.count}회`).join(', ')}. 횟수를 줄이려고 다시 쓰지는 않습니다`,
      );
    }
  }

  return warnings;
}

export interface ThinExpansionSpot {
  readonly line: string;
  readonly added: number;
}

const thinSpotLimit: number = 3;

export function findThinExpansionSpots(
  section: string,
  expanded: string,
  minimumQuotedLength: number,
): ThinExpansionSpot[] {
  const found: LineSpan[] = [];
  let searchFrom: number = 0;

  for (const match of section.matchAll(quotedDialoguePatternFor(minimumQuotedLength))) {
    const line: string = (match[1] ?? '').trim();
    const at: number = expanded.indexOf(line, searchFrom);
    if (line.length === 0 || at < 0 || match.index === undefined) {
      continue;
    }

    found.push({
      line,
      skeletonStart: match.index,
      skeletonEnd: match.index + match[0].length,
      expandedStart: at,
      expandedEnd: at + line.length,
    });
    searchFrom = at + line.length;
  }

  return found
    .slice(0, -1)
    .map((current, index) => {
      const next: LineSpan = found[index + 1] ?? current;
      const skeletonGap: number = next.skeletonStart - current.skeletonEnd;
      const expandedGap: number = next.expandedStart - current.expandedEnd;
      return { line: current.line, added: expandedGap - skeletonGap };
    })
    .sort((left, right) => left.added - right.added)
    .slice(0, thinSpotLimit);
}

export function describeThinExpansionSpots(
  spots: readonly ThinExpansionSpot[],
): string | undefined {
  if (spots.length === 0) {
    return undefined;
  }

  const quoted: string = spots
    .map((spot) => `“${spot.line.length > 20 ? `${spot.line.slice(0, 20)}…` : spot.line}”`)
    .join(', ');
  return `특히 대사 ${quoted} 다음에는 서술이 거의 붙지 않았습니다. 그 자리부터 시점 인물의 반응·해석·행동을 이미 정해진 사실 안에서 펼치세요`;
}

export function findRunAheadDialogue(
  skeleton: string,
  section: string,
  expanded: string,
  tuning: ResolvedSceneGenerationTuning,
): string[] {
  const paragraphs: string[] = section.trim().split(/\n\s*\n+/);
  const sectionStart: number = skeleton.indexOf(paragraphs[0] ?? '');
  const lastParagraph: string = paragraphs.at(-1) ?? '';
  const lastStart: number = sectionStart < 0 ? -1 : skeleton.indexOf(lastParagraph, sectionStart);
  if (lastStart < 0) {
    return [];
  }

  const quoted: RegExp = quotedDialoguePatternFor(tuning.dialogueMinimumQuotedLength);
  const linesOf = (text: string): string[] =>
    [...text.matchAll(quoted)]
      .map((match) => (match[1] ?? '').trim())
      .filter((line) => line.length >= tuning.dialogueMinimumLineLength);
  const own: Set<string> = new Set(linesOf(section));
  const later: string[] = linesOf(skeleton.slice(lastStart + lastParagraph.length)).filter(
    (line) => !own.has(line),
  );

  const written: Set<string> = new Set(linesOf(expanded));

  return [...new Set(later.filter((line) => written.has(line)))];
}

const dialogueOpeningQuotes: string = '“"';
const dialogueClosingQuotes: string = '”"';

function indexOfQuotedLine(text: string, line: string): number {
  for (let index: number = text.indexOf(line); index >= 0; index = text.indexOf(line, index + 1)) {
    const opening: string = text.slice(0, index).trimEnd().at(-1) ?? '';
    const closing: string = text.slice(index + line.length).trimStart().at(0) ?? '';
    const isWholeQuotedLine: boolean =
      dialogueOpeningQuotes.includes(opening) && dialogueClosingQuotes.includes(closing);
    if (isWholeQuotedLine) {
      return index;
    }
  }

  return -1;
}

export function trimRunAheadDialogue(expanded: string, lines: readonly string[]): string {
  const first: number = Math.min(
    ...lines.map((line) => indexOfQuotedLine(expanded, line)).filter((index) => index >= 0),
  );
  if (!Number.isFinite(first)) {
    return expanded;
  }

  const cut: number = expanded.lastIndexOf('\n\n', first);
  return cut <= 0 ? expanded : expanded.slice(0, cut).trimEnd();
}
