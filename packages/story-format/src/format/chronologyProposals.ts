import { z } from 'zod';

import {
  chronologyEventSchema,
  chronologySceneSchema,
  type ChronologyEvent,
  type ChronologyScene,
  type StoryChronology,
} from '#format/format/chronology';
import {
  chronologyDayIndex,
  chronologyMinuteOfDay,
  describeChronologyDay,
  describeChronologyWhen,
  readChronologyWhen,
  type ChronologyWhenReading,
} from '#format/format/chronologyWhen';

export interface DayOneProposal {
  readonly kind: 'day-one';
  readonly id: string;
  readonly dayOne: string;
  readonly source: string;
  readonly why: string;
}

export interface ScenePlacementProposal {
  readonly kind: 'scene';
  readonly id: string;
  readonly placement: ChronologyScene;
  readonly source: string;
  readonly why: string;
}

export interface EventProposal {
  readonly kind: 'event';
  readonly id: string;
  readonly event: ChronologyEvent;
  readonly source: string;
  readonly why: string;
}

export type ChronologyProposal = DayOneProposal | ScenePlacementProposal | EventProposal;

export interface ChronologyProposalBook {
  readonly pending: readonly ChronologyProposal[];
  readonly dropped: readonly string[];
}

export type ChronologyProposalSkipReason = 'written' | 'dropped' | 'duplicate';

export interface SkippedChronologyProposal {
  readonly proposal: ChronologyProposal;
  readonly reason: ChronologyProposalSkipReason;
}

export interface ChronologyProposalScreening {
  readonly kept: readonly ChronologyProposal[];
  readonly skipped: readonly SkippedChronologyProposal[];
}

export type ChronologyProposalRevision =
  | { readonly ok: true; readonly proposal: ChronologyProposal }
  | { readonly ok: false; readonly problem: string };

export const emptyChronologyProposalBook: ChronologyProposalBook = { pending: [], dropped: [] };

const dayOneProposalSchema: z.ZodType<DayOneProposal> = z
  .object({
    kind: z.literal('day-one'),
    id: z.string().min(1),
    dayOne: z.string().min(1),
    source: z.string(),
    why: z.string(),
  })
  .strict();

const scenePlacementProposalSchema: z.ZodType<ScenePlacementProposal> = z
  .object({
    kind: z.literal('scene'),
    id: z.string().min(1),
    placement: chronologySceneSchema,
    source: z.string(),
    why: z.string(),
  })
  .strict();

const eventProposalSchema: z.ZodType<EventProposal> = z
  .object({
    kind: z.literal('event'),
    id: z.string().min(1),
    event: chronologyEventSchema,
    source: z.string(),
    why: z.string(),
  })
  .strict();

const chronologyProposalBookSchema: z.ZodType<ChronologyProposalBook> = z
  .object({
    pending: z.array(z.union([dayOneProposalSchema, scenePlacementProposalSchema, eventProposalSchema])).readonly(),
    dropped: z.array(z.string()).readonly(),
  })
  .strict();

export function parseChronologyProposalBook(text: string): ChronologyProposalBook {
  try {
    const parsed: z.ZodSafeParseResult<ChronologyProposalBook> = chronologyProposalBookSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : emptyChronologyProposalBook;
  } catch {
    return emptyChronologyProposalBook;
  }
}

export function serializeChronologyProposalBook(book: ChronologyProposalBook): string {
  return `${JSON.stringify(book, null, 2)}\n`;
}

function normalizedText(text: string): string {
  return text.replace(/[\s\p{P}\p{S}]/gu, '');
}

function targetOf(proposal: ChronologyProposal): string {
  switch (proposal.kind) {
    case 'day-one':
      return 'day-one';
    case 'scene':
      return `scene:${proposal.placement.scene}`;
    case 'event':
      return `event:${normalizedText(proposal.event.what)}`;
  }
}

export function chronologyProposalKey(proposal: ChronologyProposal): string {
  switch (proposal.kind) {
    case 'day-one':
      return `day-one:${normalizedText(proposal.dayOne)}`;
    case 'scene':
      return `${targetOf(proposal)}:${describeChronologyDay(proposal.placement)}${proposal.placement.aside === undefined ? '' : ':past'}`;
    case 'event':
      return targetOf(proposal);
  }
}

function isWritten(proposal: ChronologyProposal, chronology: StoryChronology): boolean {
  switch (proposal.kind) {
    case 'day-one':
      return chronology.dayOne !== undefined;
    case 'scene':
      return chronology.scenes.some(({ scene }) => scene === proposal.placement.scene);
    case 'event':
      return chronology.events.some(({ what }) => normalizedText(what) === normalizedText(proposal.event.what));
  }
}

export function screenChronologyProposals(
  candidates: readonly ChronologyProposal[],
  chronology: StoryChronology,
  dropped: readonly string[],
): ChronologyProposalScreening {
  const kept: ChronologyProposal[] = [];
  const skipped: SkippedChronologyProposal[] = [];
  const targets: Set<string> = new Set();
  for (const proposal of candidates) {
    const reason: ChronologyProposalSkipReason | undefined = isWritten(proposal, chronology)
      ? 'written'
      : dropped.includes(chronologyProposalKey(proposal))
        ? 'dropped'
        : targets.has(targetOf(proposal))
          ? 'duplicate'
          : undefined;
    if (reason === undefined) {
      targets.add(targetOf(proposal));
      kept.push(proposal);
    } else {
      skipped.push({ proposal, reason });
    }
  }

  return { kept, skipped };
}

function rankOf(proposal: ChronologyProposal, orderOfScene: (scene: string) => number): readonly number[] {
  switch (proposal.kind) {
    case 'day-one':
      return [0, 0, 0];
    case 'scene':
      return [1, orderOfScene(proposal.placement.scene), 0];
    case 'event':
      return [2, chronologyDayIndex(proposal.event.when), chronologyMinuteOfDay(proposal.event.when) ?? Number.MAX_SAFE_INTEGER];
  }
}

export function orderChronologyProposals(
  proposals: readonly ChronologyProposal[],
  orderOfScene: (scene: string) => number,
): ChronologyProposal[] {
  const compare = (left: readonly number[], right: readonly number[]): number =>
    left.map((value, index) => value - (right[index] ?? 0)).find((difference) => difference !== 0) ?? 0;
  return [...proposals].sort((left, right) => compare(rankOf(left, orderOfScene), rankOf(right, orderOfScene)));
}

function describeEvent(event: ChronologyEvent, nameOf: (id: string) => string, date?: string): string {
  const who: string = (event.who ?? []).map(nameOf).join(', ');
  const notes: readonly string[] = [
    event.knows === undefined || event.knows.length === 0 ? '' : `아는 인물: ${event.knows.map(nameOf).join(', ')}`,
    event.learns === undefined || event.learns.length === 0
      ? ''
      : `알게 됨: ${event.learns.map(({ who: learner, scene }) => `${nameOf(learner)}@${nameOf(scene)}`).join(', ')}`,
    event.reveal === undefined ? '' : `밝히는 씬: ${nameOf(event.reveal)}`,
    event.tell === true ? '밝히기 전에도 아는 인물이 나오면 알림' : '',
  ].filter((note) => note.length > 0);
  const place: string = event.place === undefined ? '' : ` (${nameOf(event.place)})`;
  return [`${describeChronologyWhen(event.when, date)}, ${who.length === 0 ? '' : `${who}: `}${event.what}${place}`, ...notes].join(' · ');
}

export function describeChronologyProposal(
  proposal: ChronologyProposal,
  nameOf: (id: string) => string,
  date?: string,
): string {
  switch (proposal.kind) {
    case 'day-one':
      return `1일째: ${proposal.dayOne}`;
    case 'scene':
      return `씬 ${nameOf(proposal.placement.scene)} → ${describeChronologyDay(proposal.placement, date)}${proposal.placement.aside === undefined ? '' : ' (회상)'}`;
    case 'event':
      return `사건 ${proposal.event.id}: ${describeEvent(proposal.event, nameOf, date)}`;
  }
}

function revisePlacement(proposal: ScenePlacementProposal, text: string): ChronologyProposalRevision {
  const reading: ChronologyWhenReading = readChronologyWhen(text);
  if (!reading.ok) {
    return { ok: false, problem: reading.problem };
  }

  const { day, before } = reading.when;
  const { aside, from, scene } = proposal.placement;
  const placement: ChronologyScene = {
    scene,
    ...(day === undefined ? {} : { day }),
    ...(before === undefined ? {} : { before }),
    ...(aside === undefined ? {} : { aside }),
    from,
  };
  return { ok: true, proposal: { ...proposal, placement } };
}

export function reviseChronologyProposal(proposal: ChronologyProposal, text: string): ChronologyProposalRevision {
  const written: string = text.trim();
  if (written.length === 0) {
    return { ok: false, problem: '고쳐 받을 글이 비어 있습니다.' };
  }

  switch (proposal.kind) {
    case 'day-one':
      return { ok: true, proposal: { ...proposal, dayOne: written } };
    case 'scene':
      return revisePlacement(proposal, written);
    case 'event':
      return { ok: true, proposal: { ...proposal, event: { ...proposal.event, what: written } } };
  }
}
