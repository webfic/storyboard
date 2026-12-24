import {
  arrangeTimetable,
  renderSceneBeat,
  sceneBeatCoordinateLabels,
  type BeatAside,
  type BeatRelation,
  type SceneBeat,
  type SceneBeatDetail,
  type TimetableBeat,
} from '@storyboard/story-format';

import { wordBeatsForReader, type BeatWording } from '#drafts/pipeline/beatWording';
import { countSharedShingles, normalizeForMatch } from '#drafts/pipeline/textMatch';

const SCENE_BREAK_LINE: string = '---';
const SEGMENT_MARKER: RegExp = /⟪\s*대목\s*(\d+)\s*⟫/g;
const ANY_MARKER: RegExp = /⟪[^⟪⟫\n]*⟫/g;

interface SkeletonCallBeats {
  beats: number[];
  markers: number[];
}

export interface PlannedSceneSegment {
  readonly beats: readonly number[];
  readonly coordinate: string | undefined;
}

export interface SceneBreakPlan {
  readonly segments: readonly PlannedSceneSegment[];
}

const placeStopWords: Set<string> = new Set([
  '앞',
  '뒤',
  '옆',
  '안',
  '밖',
  '근처',
  '그리고',
  '및',
  '쪽',
  '사이',
]);

function isAfterTimeBreak(number: number, relation: BeatRelation, jumpMinutes: number): boolean {
  if (relation.kind === 'aside') {
    return relation.inside !== undefined && isAfterTimeBreak(number, relation.inside, jumpMinutes);
  }

  const isMeasuredFromPreviousBeat: boolean = 'after' in relation && relation.after === number - 1;
  if (!isMeasuredFromPreviousBeat) {
    return false;
  }

  return (
    relation.kind === 'jump' ||
    (relation.kind === 'back' && (relation.minutes === undefined || relation.minutes >= jumpMinutes))
  );
}

function asideOf(position: TimetableBeat | undefined): BeatAside | undefined {
  return position?.relation.kind === 'aside' ? position.relation.aside : undefined;
}

export function placeWords(place: string): string[] {
  return place
    .split(/[\s,·、/()]+/)
    .map((word) => word.replace(/(?:과|와|의|에서|으로|로)$/, ''))
    .filter((word) => word.length > 0 && !placeStopWords.has(word));
}

function detailOf(beat: SceneBeat): Exclude<SceneBeat, string> | undefined {
  return typeof beat === 'string' ? undefined : beat;
}

function shouldBreakBefore(
  beat: SceneBeat,
  position: TimetableBeat,
  previous: TimetableBeat | undefined,
  segmentPlaceWords: ReadonlySet<string>,
  jumpMinutes: number,
): boolean {
  const detail: Exclude<SceneBeat, string> | undefined = detailOf(beat);
  if (detail?.break !== undefined) {
    return detail.break;
  }

  if (detail?.place !== undefined && segmentPlaceWords.size > 0) {
    const words: string[] = placeWords(detail.place);
    if (words.length > 0 && !words.some((word) => segmentPlaceWords.has(word))) {
      return true;
    }
  }

  return asideOf(position) !== asideOf(previous) || isAfterTimeBreak(position.number, position.relation, jumpMinutes);
}

function formatSegmentCoordinate(
  beats: readonly SceneBeat[],
  indexes: readonly number[],
  wording: BeatWording,
): string | undefined {
  const details: SceneBeatDetail[] = indexes
    .map((index) => detailOf(beats[index] as SceneBeat))
    .filter((detail) => detail !== undefined);
  const unique = (values: readonly (string | undefined)[]): string[] => [
    ...new Set(values.filter((value): value is string => value !== undefined)),
  ];

  const cast: string[] = unique(details.flatMap((detail) => (detail.cast ?? []).map(wording.castName)));
  const places: string[] = unique(details.map((detail) => detail.place));
  const time: string | undefined = wording.passageTime(indexes);

  const parts: string[] = [
    cast.length > 0 ? `${sceneBeatCoordinateLabels.cast}: ${cast.join(', ')}` : undefined,
    places.length > 0 ? `${sceneBeatCoordinateLabels.place}: ${places.join(' → ')}` : undefined,
    time !== undefined ? `${sceneBeatCoordinateLabels.time}: ${time}` : undefined,
  ].filter((part): part is string => part !== undefined);

  return parts.length > 0 ? parts.join(' / ') : undefined;
}

export function planSceneBreaks(
  beats: readonly SceneBeat[] | undefined,
  wording: BeatWording,
  jumpMinutes: number,
): SceneBreakPlan | undefined {
  const list: readonly SceneBeat[] = beats ?? [];
  const hasCoordinates: boolean = list.some((beat) => {
    const detail: Exclude<SceneBeat, string> | undefined = detailOf(beat);
    return (
      detail?.place !== undefined ||
      detail?.time !== undefined ||
      detail?.aside !== undefined ||
      detail?.break !== undefined
    );
  });

  if (list.length === 0 || !hasCoordinates) {
    return undefined;
  }

  const timetable: readonly TimetableBeat[] = arrangeTimetable(list, { jumpMinutes });
  const groups: number[][] = [];
  let placeWordSet: Set<string> = new Set<string>();

  list.forEach((beat, index) => {
    const position: TimetableBeat = timetable[index] as TimetableBeat;
    if (index === 0 || shouldBreakBefore(beat, position, timetable[index - 1], placeWordSet, jumpMinutes)) {
      groups.push([]);
      placeWordSet = new Set();
    }

    groups.at(-1)?.push(index);
    const place: string | undefined = detailOf(beat)?.place;
    if (place !== undefined) {
      placeWords(place).forEach((word) => placeWordSet.add(word));
    }
  });

  return {
    segments: groups.map((group) => ({
      beats: group,
      coordinate: formatSegmentCoordinate(list, group, wording),
    })),
  };
}

export interface ScenePassage {
  readonly passageNumber: number;
  readonly firstBeat: number;
  readonly lastBeat: number;
  readonly coordinate: string | undefined;
}

export function planScenePassages(
  beats: readonly SceneBeat[] | undefined,
  castName: (ref: string) => string,
  jumpMinutes: number,
): readonly ScenePassage[] | undefined {
  const plan: SceneBreakPlan | undefined = planSceneBreaks(beats, wordBeatsForReader(beats ?? [], castName), jumpMinutes);

  return plan?.segments.map((segment, index): ScenePassage => ({
    passageNumber: index + 1,
    firstBeat: (segment.beats[0] ?? 0) + 1,
    lastBeat: (segment.beats.at(-1) ?? 0) + 1,
    coordinate: segment.coordinate,
  }));
}

export function renderPlannedNarrative(
  beats: readonly SceneBeat[],
  plan: SceneBreakPlan,
  wording: BeatWording,
  onlyBeats?: readonly number[],
  offscreenAt?: (index: number) => readonly string[],
): string {
  return plan.segments
    .flatMap((segment, index) => {
      const chosen: number[] = segment.beats.filter(
        (beat) => onlyBeats === undefined || onlyBeats.includes(beat),
      );
      if (chosen.length === 0) {
        return [];
      }

      const rendered: string[] = chosen.map((beat) =>
        [
          renderSceneBeat(beats[beat] as SceneBeat, wording.castName, () => wording.beatTime(beat)),
          ...(offscreenAt?.(beat) ?? []),
        ].join('\n'),
      );
      const marker: string = chosen[0] === segment.beats[0] ? `⟪대목 ${index + 1}⟫\n` : '';
      return [`${marker}${rendered.join('\n\n')}`];
    })
    .join('\n\n');
}

export interface SkeletonCall {
  readonly beats: readonly number[];
  readonly markers: readonly number[];
}

export function planSkeletonCalls(
  plan: SceneBreakPlan,
  targetLength: number | undefined,
  charsPerCall: number,
): SkeletonCall[] {
  const totalBeats: number = plan.segments.reduce((sum, segment) => sum + segment.beats.length, 0);
  if (targetLength === undefined || totalBeats === 0) {
    return [
      {
        beats: plan.segments.flatMap((segment) => segment.beats),
        markers: plan.segments.map((_, index) => index + 1),
      },
    ];
  }

  const shareOf = (beatCount: number): number => (targetLength * beatCount) / totalBeats;
  const calls: SkeletonCallBeats[] = [];

  plan.segments.forEach((segment, index) => {
    const last: SkeletonCallBeats | undefined = calls.at(-1);
    if (last !== undefined && shareOf(last.beats.length + segment.beats.length) <= charsPerCall) {
      last.beats.push(...segment.beats);
      last.markers.push(index + 1);
      return;
    }

    const chunkCount: number = Math.max(1, Math.ceil(shareOf(segment.beats.length) / charsPerCall));
    let rest: number[] = [...segment.beats];
    for (let chunk: number = 0; chunk < chunkCount; chunk += 1) {
      const size: number = Math.ceil(rest.length / (chunkCount - chunk));
      calls.push({ beats: rest.slice(0, size), markers: chunk === 0 ? [index + 1] : [] });
      rest = rest.slice(size);
    }
  });

  return calls;
}

export function ensureLeadingMarker(text: string, segmentNumber: number): string {
  const hasMarker: boolean = [...text.matchAll(SEGMENT_MARKER)].some(
    (match) => Number(match[1]) === segmentNumber,
  );
  return hasMarker ? text : `⟪대목 ${segmentNumber}⟫\n${text}`;
}

export function keepOnlyMarkers(text: string, allowed: readonly number[]): string {
  return text
    .split('\n')
    .flatMap((line) => {
      const stripped: string = line.replace(SEGMENT_MARKER, (marker, number: string) =>
        allowed.includes(Number(number)) ? marker : '',
      );
      return stripped === line || stripped.trim().length > 0 ? [stripped] : [];
    })
    .join('\n');
}

export function countMissingSegmentMarkers(
  text: string,
  segmentNumbers: readonly number[],
): number {
  const seen: Set<number> = new Set(
    [...text.matchAll(SEGMENT_MARKER)].map((match) => Number(match[1])),
  );
  return segmentNumbers.filter((segmentNumber) => !seen.has(segmentNumber)).length;
}

export interface PlannedBreakResult {
  readonly text: string;
  readonly coordinates: readonly (string | undefined)[];
  readonly beats: readonly (readonly number[])[];
  readonly missingMarkers: number;
  readonly hasNoMarkers: boolean;
}

class PlannedBreakAssembly {
  private readonly lines: string[] = [];
  private readonly seen: Set<number> = new Set<number>();
  private readonly coordinates: (string | undefined)[] = [];
  private readonly openingNumbers: number[] = [];

  public constructor(private readonly plan: SceneBreakPlan) {}

  public addSkeletonLine(line: string): void {
    if (line.trim() === SCENE_BREAK_LINE) {
      return;
    }

    const markers: number[] = [...line.matchAll(SEGMENT_MARKER)].map((match) => Number(match[1]));
    for (const segmentNumber of markers) {
      this.addSegmentMarker(segmentNumber);
    }

    this.addLineWithoutMarkers(line);
  }

  public finish(): PlannedBreakResult {
    if (this.coordinates.length === 0) {
      this.openSegment(1);
    }

    return {
      text: this.lines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
      coordinates: this.coordinates,
      beats: this.collectSegmentBeats(),
      missingMarkers: this.plan.segments.length - this.seen.size,
      hasNoMarkers: this.seen.size === 0,
    };
  }

  private addSegmentMarker(segmentNumber: number): void {
    if (!this.isUnseenPlannedSegment(segmentNumber)) {
      return;
    }

    this.seen.add(segmentNumber);
    if (segmentNumber === 1 || !this.hasContent()) {
      if (this.coordinates.length === 0) {
        this.openSegment(segmentNumber);
      }
      return;
    }

    if (this.coordinates.length === 0) {
      this.openSegment(1);
    }
    this.lines.push('', SCENE_BREAK_LINE, '');
    this.openSegment(segmentNumber);
  }

  private isUnseenPlannedSegment(segmentNumber: number): boolean {
    return (
      !this.seen.has(segmentNumber) &&
      segmentNumber >= 1 &&
      segmentNumber <= this.plan.segments.length
    );
  }

  private addLineWithoutMarkers(line: string): void {
    const rest: string = line.replace(ANY_MARKER, '');
    if (rest === line) {
      this.lines.push(line);
    } else if (rest.trim().length > 0) {
      this.lines.push(rest.trim());
    }
  }

  private hasContent(): boolean {
    return this.lines.some((line) => line.trim().length > 0);
  }

  private openSegment(segmentNumber: number): void {
    this.coordinates.push(this.plan.segments[segmentNumber - 1]?.coordinate);
    this.openingNumbers.push(segmentNumber);
  }

  private collectSegmentBeats(): number[][] {
    return this.openingNumbers.map((opening, index) => {
      const next: number = this.openingNumbers[index + 1] ?? this.plan.segments.length + 1;
      const from: number = index === 0 ? 1 : opening;
      return this.plan.segments.slice(from - 1, next - 1).flatMap((segment) => segment.beats);
    });
  }
}

export function applyPlannedSceneBreaks(
  skeleton: string,
  plan: SceneBreakPlan,
): PlannedBreakResult {
  const assembly: PlannedBreakAssembly = new PlannedBreakAssembly(plan);

  for (const line of skeleton.split('\n')) {
    assembly.addSkeletonLine(line);
  }

  return assembly.finish();
}

export function countSceneBreakLines(text: string): number {
  return text.split('\n').filter((line) => line.trim() === SCENE_BREAK_LINE).length;
}

export function endsWithSceneBreak(text: string): boolean {
  return text.trimEnd().split('\n').at(-1)?.trim() === SCENE_BREAK_LINE;
}

export function restoreClosingSceneBreak(sectionSkeleton: string, expanded: string): string {
  const isClosingBreakMissing: boolean =
    endsWithSceneBreak(sectionSkeleton) && !endsWithSceneBreak(expanded);

  return isClosingBreakMissing ? `${expanded.trimEnd()}\n\n${SCENE_BREAK_LINE}` : expanded;
}

function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

function similarity(paragraph: string, reference: string): number {
  const needle: string = normalizeForMatch(paragraph);
  return needle.length === 0
    ? 0
    : countSharedShingles(needle, normalizeForMatch(reference)) / needle.length;
}

interface ParagraphMatch {
  readonly index: number;
  readonly score: number;
}

function splitSkeletonSegments(sectionSkeleton: string): string[] {
  const skeletonParts: string[][] = [[]];
  for (const line of sectionSkeleton.split('\n')) {
    if (line.trim() === SCENE_BREAK_LINE) {
      skeletonParts.push([]);
    } else {
      skeletonParts.at(-1)?.push(line);
    }
  }

  return skeletonParts.map((lines) => lines.join('\n').trim());
}

function paragraphsWithoutSceneBreaks(expanded: string): string[] {
  return paragraphsOf(
    expanded
      .split('\n')
      .filter((line) => line.trim() !== SCENE_BREAK_LINE)
      .join('\n'),
  );
}

function findBestParagraphMatch(
  anchor: string,
  paragraphs: readonly string[],
  lastIndex: number,
): ParagraphMatch | undefined {
  let best: ParagraphMatch | undefined;

  for (let index: number = lastIndex + 1; index < paragraphs.length; index += 1) {
    const score: number = similarity(anchor, paragraphs[index] as string);
    if (score > 0 && (best === undefined || score > best.score)) {
      best = { index, score };
    }
  }

  return best;
}

function locateSegmentStart(
  inner: readonly string[],
  segment: number,
  paragraphs: readonly string[],
  lastIndex: number,
): number | undefined {
  const current: string = inner[segment] as string;
  const anchor: string = paragraphsOf(current)[0] ?? '';
  const best: ParagraphMatch | undefined = findBestParagraphMatch(anchor, paragraphs, lastIndex);
  if (best === undefined) {
    return undefined;
  }

  const before: string | undefined = paragraphs[best.index - 1];
  const isBeforeCloserToCurrent: boolean =
    before !== undefined &&
    best.index - 1 > lastIndex &&
    similarity(before, current) > similarity(before, inner[segment - 1] as string);

  return isBeforeCloserToCurrent ? best.index - 1 : best.index;
}

function locateBreakIndices(
  inner: readonly string[],
  paragraphs: readonly string[],
): number[] | undefined {
  const breakBefore: number[] = [];
  let lastIndex: number = 0;

  for (let segment: number = 1; segment < inner.length; segment += 1) {
    const index: number | undefined = locateSegmentStart(inner, segment, paragraphs, lastIndex);
    if (index === undefined) {
      return undefined;
    }

    breakBefore.push(index);
    lastIndex = index;
  }

  return breakBefore;
}

function insertSceneBreaks(
  paragraphs: readonly string[],
  breakBefore: readonly number[],
): string[] {
  const blocks: string[] = [];
  paragraphs.forEach((paragraph, index) => {
    if (breakBefore.includes(index)) {
      blocks.push(SCENE_BREAK_LINE);
    }
    blocks.push(paragraph);
  });

  return blocks;
}

export function restoreSceneBreaks(sectionSkeleton: string, expanded: string): string | undefined {
  const segments: string[] = splitSkeletonSegments(sectionSkeleton);
  const paragraphs: string[] = paragraphsWithoutSceneBreaks(expanded);

  const hasLeadingBreak: boolean = segments[0] === '';
  const hasTrailingBreak: boolean = segments.length > 1 && segments.at(-1) === '';
  const inner: string[] = segments.slice(
    hasLeadingBreak ? 1 : 0,
    hasTrailingBreak ? -1 : undefined,
  );
  const breakBefore: number[] | undefined = locateBreakIndices(inner, paragraphs);

  if (breakBefore === undefined) {
    return undefined;
  }

  return [
    ...(hasLeadingBreak ? [SCENE_BREAK_LINE] : []),
    ...insertSceneBreaks(paragraphs, breakBefore),
    ...(hasTrailingBreak ? [SCENE_BREAK_LINE] : []),
  ].join('\n\n');
}

const quotedLine: RegExp = /[“"][^”"\n]+[”"]/g;

function beatCastSize(beat: SceneBeat | undefined): number {
  return detailOf(beat ?? '')?.cast?.length ?? 0;
}

function shortBeatText(beat: SceneBeat): string {
  const text: string = typeof beat === 'string' ? beat : beat.text;
  return text.length > 24 ? `${text.slice(0, 24)}…` : text;
}

export function findThinDialogueBeats(
  skeleton: string,
  plan: SceneBreakPlan,
  beats: readonly SceneBeat[],
  thinTurns: number,
): string[] {
  const textBySegment: Map<number, string> = new Map<number, string>();
  let current: number | undefined;

  for (const line of skeleton.split('\n')) {
    const marker: RegExpExecArray | undefined = [...line.matchAll(SEGMENT_MARKER)].at(-1);
    if (marker) {
      current = Number(marker[1]);
    }
    if (current !== undefined) {
      textBySegment.set(current, `${textBySegment.get(current) ?? ''}\n${line}`);
    }
  }

  return plan.segments.flatMap((segment, index) => {
    const conversational: number[] = segment.beats.filter((beat) => beatCastSize(beats[beat]) >= 2);
    const text: string | undefined = textBySegment.get(index + 1);
    if (conversational.length === 0 || text === undefined) {
      return [];
    }

    const turns: number = text.match(quotedLine)?.length ?? 0;
    return turns < thinTurns * conversational.length
      ? conversational.map((beat) => shortBeatText(beats[beat] as SceneBeat))
      : [];
  });
}
