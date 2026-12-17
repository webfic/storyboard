import { z } from 'zod';

export type ValueOrigin = 'author' | 'derived' | 'agent';

export const valueOrigins: readonly [ValueOrigin, ...ValueOrigin[]] = ['author', 'derived', 'agent'];

export type DayPart = 'dawn' | 'morning' | 'forenoon' | 'noon' | 'afternoon' | 'evening' | 'night';

export const dayParts: readonly [DayPart, ...DayPart[]] = [
  'dawn',
  'morning',
  'forenoon',
  'noon',
  'afternoon',
  'evening',
  'night',
];

export type BeatAside = 'past' | 'meanwhile';

export const beatAsides: readonly [BeatAside, ...BeatAside[]] = ['past', 'meanwhile'];

export interface BeatTime {
  readonly day: number;
  readonly clock?: string;
  readonly part?: DayPart;
  readonly until?: string;
  readonly note?: string;
  readonly from: ValueOrigin;
}

export interface OffscreenEntry {
  readonly who: string;
  readonly place?: string;
  readonly doing: string;
  readonly known: boolean | number;
  readonly from: ValueOrigin;
}

export type SceneAnchorKind = 'start' | 'appointment';

export const sceneAnchorKinds: readonly [SceneAnchorKind, ...SceneAnchorKind[]] = ['start', 'appointment'];

export interface SceneAnchor {
  readonly kind: SceneAnchorKind;
  readonly day: number;
  readonly clock?: string;
  readonly part?: DayPart;
  readonly what?: string;
  readonly from: ValueOrigin;
}

interface PointInDay {
  readonly clock?: string;
  readonly part?: DayPart;
}

const clockPattern: RegExp = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function isClockTime(value: string): boolean {
  return clockPattern.test(value);
}

export function isDayPart(value: string): value is DayPart {
  return (dayParts as readonly string[]).includes(value);
}

function hasOnePointAtMost({ clock, part }: PointInDay): boolean {
  return clock === undefined || part === undefined;
}

const clockSchema: z.ZodType<string> = z.string().refine(isClockTime, {
  message: '시계 시각은 «15:40»처럼 24시간으로 적습니다.',
});

const daySchema: z.ZodType<number> = z.number().int().positive();

const beatTextSchema: z.ZodType<string> = z.string().trim().min(1);

const onePointMessage: string = 'clock 과 part 는 함께 적지 않습니다.';

export const beatTimeSchema: z.ZodType<BeatTime> = z
  .object({
    day: daySchema,
    clock: clockSchema.optional(),
    part: z.enum(dayParts).optional(),
    until: z
      .string()
      .refine((value) => isClockTime(value) || isDayPart(value), {
        message: 'until 은 «16:10» 같은 시계 시각이나 때(part 의 값)로 적습니다.',
      })
      .optional(),
    note: beatTextSchema.optional(),
    from: z.enum(valueOrigins),
  })
  .strict()
  .refine(hasOnePointAtMost, { message: onePointMessage })
  .refine(({ clock, part, until, note }) => [clock, part, until, note].some((value) => value !== undefined), {
    message: '시각에는 clock, part, until, note 가운데 하나가 있어야 합니다.',
  });

export const offscreenEntrySchema: z.ZodType<OffscreenEntry> = z
  .object({
    who: beatTextSchema,
    place: beatTextSchema.optional(),
    doing: beatTextSchema,
    known: z.union([z.boolean(), z.number().int().positive()]),
    from: z.enum(valueOrigins),
  })
  .strict();

export const sceneAnchorSchema: z.ZodType<SceneAnchor> = z
  .object({
    kind: z.enum(sceneAnchorKinds),
    day: daySchema,
    clock: clockSchema.optional(),
    part: z.enum(dayParts).optional(),
    what: beatTextSchema.optional(),
    from: z.enum(valueOrigins),
  })
  .strict()
  .refine(hasOnePointAtMost, { message: onePointMessage })
  .refine(({ clock, part }) => clock !== undefined || part !== undefined, {
    message: '고정 시각에는 clock 이나 part 가 있어야 합니다.',
  })
  .refine(({ kind, what }) => kind === 'start' || what !== undefined, {
    message: '약속에는 무엇인지(what)를 적습니다.',
  });
