import { z } from 'zod';

import { parseJsonObject } from '#contracts/contracts/aiResponseParser';

export interface ProposedChronologyBasis {
  readonly source: string;
  readonly why: string;
}

export interface ProposedDayOne extends ProposedChronologyBasis {
  readonly text: string;
}

export interface ProposedScenePlacement extends ProposedChronologyBasis {
  readonly scene: string;
  readonly when: string;
  readonly isPast: boolean;
}

export interface ProposedChronologyEvent extends ProposedChronologyBasis {
  readonly id?: string;
  readonly when: string;
  readonly what: string;
  readonly who: readonly string[];
  readonly place?: string;
  readonly knows: readonly string[];
  readonly learns: readonly string[];
  readonly reveal?: string;
}

export interface ProposedChronology {
  readonly dayOne?: ProposedDayOne;
  readonly scenes: readonly ProposedScenePlacement[];
  readonly events: readonly ProposedChronologyEvent[];
}

interface RawBasis {
  source?: string | null;
  why?: string | null;
}

interface RawDayOne extends RawBasis {
  text: string;
}

interface RawScene extends RawBasis {
  scene: string | number;
  when: string | number;
  past?: boolean | null;
}

interface RawEvent extends RawBasis {
  id?: string | null;
  when: string;
  what: string;
  who?: string[] | null;
  place?: string | null;
  knows?: string[] | null;
  learns?: string[] | null;
  reveal?: string | number | null;
}

const basisShape = {
  source: z.string().nullable().optional(),
  why: z.string().nullable().optional(),
} satisfies z.ZodRawShape;

const rawDayOneSchema: z.ZodType<RawDayOne> = z.object({ ...basisShape, text: z.string() });

const rawSceneSchema: z.ZodType<RawScene> = z.object({
  ...basisShape,
  scene: z.union([z.string(), z.number()]),
  when: z.union([z.string(), z.number()]),
  past: z.boolean().nullable().optional(),
});

const rawEventSchema: z.ZodType<RawEvent> = z.object({
  ...basisShape,
  id: z.string().nullable().optional(),
  when: z.string(),
  what: z.string(),
  who: z.array(z.string()).nullable().optional(),
  place: z.string().nullable().optional(),
  knows: z.array(z.string()).nullable().optional(),
  learns: z.array(z.string()).nullable().optional(),
  reveal: z.union([z.string(), z.number()]).nullable().optional(),
});

function trimmed(value: string | number | null | undefined): string | undefined {
  const text: string | undefined = value === null || value === undefined ? undefined : String(value).trim();
  return text === undefined || text.length === 0 ? undefined : text;
}

function namesOf(values: readonly string[] | null | undefined): string[] {
  return (values ?? []).flatMap((value) => trimmed(value) ?? []);
}

function basisOf(raw: RawBasis): ProposedChronologyBasis {
  return { source: trimmed(raw.source) ?? '', why: trimmed(raw.why) ?? '' };
}

function itemsOf<T>(value: unknown, schema: z.ZodType<T>): T[] {
  return (Array.isArray(value) ? value : []).flatMap((item): T[] => {
    const parsed: z.ZodSafeParseResult<T> = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

function toScene(raw: RawScene): ProposedScenePlacement[] {
  const scene: string | undefined = trimmed(raw.scene);
  const when: string | undefined = trimmed(raw.when);
  return scene === undefined || when === undefined ? [] : [{ ...basisOf(raw), scene, when, isPast: raw.past === true }];
}

function toEvent(raw: RawEvent): ProposedChronologyEvent[] {
  const when: string | undefined = trimmed(raw.when);
  const what: string | undefined = trimmed(raw.what);
  const id: string | undefined = trimmed(raw.id);
  const place: string | undefined = trimmed(raw.place);
  const reveal: string | undefined = trimmed(raw.reveal);
  if (when === undefined || what === undefined) {
    return [];
  }

  return [
    {
      ...basisOf(raw),
      ...(id === undefined ? {} : { id }),
      when,
      what,
      who: namesOf(raw.who),
      ...(place === undefined ? {} : { place }),
      knows: namesOf(raw.knows),
      learns: namesOf(raw.learns),
      ...(reveal === undefined ? {} : { reveal }),
    },
  ];
}

function toDayOne(value: unknown): ProposedDayOne | undefined {
  const parsed: z.ZodSafeParseResult<RawDayOne> = rawDayOneSchema.safeParse(value);
  const text: string | undefined = parsed.success ? trimmed(parsed.data.text) : undefined;
  return !parsed.success || text === undefined ? undefined : { ...basisOf(parsed.data), text };
}

export function coerceProposedChronology(rawText: string): ProposedChronology {
  const parsed: Record<string, unknown> | null = parseJsonObject(rawText);
  const dayOne: ProposedDayOne | undefined = toDayOne(parsed?.dayOne);
  return {
    ...(dayOne === undefined ? {} : { dayOne }),
    scenes: itemsOf(parsed?.scenes, rawSceneSchema).flatMap(toScene),
    events: itemsOf(parsed?.events, rawEventSchema).flatMap(toEvent),
  };
}
