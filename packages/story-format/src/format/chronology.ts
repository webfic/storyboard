import yaml from 'js-yaml';
import { z, ZodError } from 'zod';

import { dayParts, isClockTime, isDayPart, type DayPart, type ValueOrigin } from '#format/element/beatTime';
import { elementIdSchema, elementSlugSchema, headerTextSchema } from '#format/element/elementId';
import { STORYBOARD_RELATIVE_PATHS } from '#format/format/paths';

export type ChronologyOrigin = Extract<ValueOrigin, 'author' | 'agent'>;

export const chronologyOrigins: readonly [ChronologyOrigin, ...ChronologyOrigin[]] = ['author', 'agent'];

export interface StoryAgo {
  readonly years?: number;
  readonly months?: number;
  readonly days?: number;
}

export interface ChronologyWhen {
  readonly day?: number;
  readonly before?: StoryAgo;
  readonly clock?: string;
  readonly part?: DayPart;
  readonly until?: string;
}

export type ChronologySceneAside = 'past';

export interface ChronologyScene {
  readonly scene: string;
  readonly day?: number;
  readonly before?: StoryAgo;
  readonly aside?: ChronologySceneAside;
  readonly from: ChronologyOrigin;
}

export interface ChronologyLearning {
  readonly who: string;
  readonly scene: string;
}

export interface ChronologyEvent {
  readonly id: string;
  readonly when: ChronologyWhen;
  readonly what: string;
  readonly who?: readonly string[];
  readonly place?: string;
  readonly knows?: readonly string[];
  readonly learns?: readonly ChronologyLearning[];
  readonly reveal?: string;
  readonly tell?: boolean;
  readonly from: ChronologyOrigin;
}

export interface StoryChronology {
  readonly dayOne?: string;
  readonly date?: string;
  readonly scenes: readonly ChronologyScene[];
  readonly events: readonly ChronologyEvent[];
}

export const emptyChronology: StoryChronology = { scenes: [], events: [] };

export type ChronologyParseErrorCode = 'invalid-yaml' | 'invalid-shape';

export class ChronologyParseError extends Error {
  public constructor(
    public readonly code: ChronologyParseErrorCode,
    message: string,
    public override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ChronologyParseError';
  }
}

const datePattern: RegExp = /^(\d{4})-(\d{2})-(\d{2})$/;

function isCalendarDate(value: string): boolean {
  const match: RegExpExecArray | null = datePattern.exec(value);
  if (match === null) {
    return false;
  }

  const [year, month, day]: number[] = match.slice(1).map(Number);
  const date: Date = new Date(Date.UTC(year as number, (month as number) - 1, day as number));
  return date.getUTCMonth() === (month as number) - 1 && date.getUTCDate() === day;
}

const countSchema: z.ZodType<number> = z.number().int().positive();

const storyAgoSchema: z.ZodType<StoryAgo> = z
  .object({ years: countSchema.optional(), months: countSchema.optional(), days: countSchema.optional() })
  .strict()
  .refine(({ years, months, days }) => [years, months, days].some((count) => count !== undefined), {
    message: 'before 에는 years, months, days 가운데 하나가 있어야 합니다.',
  });

const pointSchema: z.ZodType<string> = z.string().refine((value) => isClockTime(value) || isDayPart(value), {
  message: '«16:10» 같은 시계 시각이나 때(part 의 값)로 적습니다.',
});

interface DayOrBefore {
  readonly day?: number;
  readonly before?: StoryAgo;
}

function hasDayOrBefore({ day, before }: DayOrBefore): boolean {
  return (day === undefined) !== (before === undefined);
}

const dayOrBeforeMessage: string = 'day 와 before 가운데 하나만 적습니다.';

const chronologyWhenSchema: z.ZodType<ChronologyWhen> = z
  .object({
    day: countSchema.optional(),
    before: storyAgoSchema.optional(),
    clock: z.string().refine(isClockTime, { message: '시계 시각은 «15:40»처럼 24시간으로 적습니다.' }).optional(),
    part: z.enum(dayParts).optional(),
    until: pointSchema.optional(),
  })
  .strict()
  .refine(hasDayOrBefore, { message: dayOrBeforeMessage })
  .refine(({ clock, part }) => clock === undefined || part === undefined, {
    message: 'clock 과 part 는 함께 적지 않습니다.',
  });

export const chronologySceneSchema: z.ZodType<ChronologyScene> = z
  .object({
    scene: elementIdSchema,
    day: countSchema.optional(),
    before: storyAgoSchema.optional(),
    aside: z.literal('past').optional(),
    from: z.enum(chronologyOrigins),
  })
  .strict()
  .refine(hasDayOrBefore, { message: dayOrBeforeMessage });

const chronologyLearningSchema: z.ZodType<ChronologyLearning> = z
  .object({ who: elementIdSchema, scene: elementIdSchema })
  .strict();

export const chronologyEventSchema: z.ZodType<ChronologyEvent> = z
  .object({
    id: elementSlugSchema,
    when: chronologyWhenSchema,
    what: headerTextSchema,
    who: z.array(elementIdSchema).readonly().optional(),
    place: headerTextSchema.optional(),
    knows: z.array(elementIdSchema).readonly().optional(),
    learns: z.array(chronologyLearningSchema).readonly().optional(),
    reveal: elementIdSchema.optional(),
    tell: z.boolean().optional(),
    from: z.enum(chronologyOrigins),
  })
  .strict();

function findDuplicate(values: readonly string[]): string | undefined {
  return values.find((value, index) => values.indexOf(value) !== index);
}

function listChronologyIssues(chronology: StoryChronology): readonly string[] {
  const duplicateScene: string | undefined = findDuplicate(chronology.scenes.map(({ scene }) => scene));
  const duplicateEvent: string | undefined = findDuplicate(chronology.events.map(({ id }) => id));

  return [
    duplicateScene === undefined ? undefined : `씬이 두 번 놓였습니다: ${duplicateScene}`,
    duplicateEvent === undefined ? undefined : `사건 id 가 두 번 나옵니다: ${duplicateEvent}`,
    chronology.date === undefined || isCalendarDate(chronology.date)
      ? undefined
      : `date 는 «2031-03-02»처럼 있는 날짜로 적습니다: ${chronology.date}`,
  ].filter((issue): issue is string => issue !== undefined);
}

const storyChronologySchema: z.ZodType<StoryChronology> = z
  .object({
    dayOne: headerTextSchema.optional(),
    date: z.string().optional(),
    scenes: z.array(chronologySceneSchema).readonly().default([]),
    events: z.array(chronologyEventSchema).readonly().default([]),
  })
  .strict()
  .superRefine((chronology, context) => {
    for (const message of listChronologyIssues(chronology)) {
      context.addIssue({ code: 'custom', message });
    }
  });

function describeShapeError(error: ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.') || '(맨 위)'}: ${issue.message}`).join('; ');
}

function loadChronologyYaml(text: string, fileName: string): unknown {
  try {
    return yaml.load(text, { schema: yaml.CORE_SCHEMA }) ?? {};
  } catch (error) {
    throw new ChronologyParseError('invalid-yaml', `${fileName} 의 YAML 을 읽을 수 없습니다.`, error);
  }
}

function checkChronologyShape(value: unknown, fileName: string): StoryChronology {
  const result: z.ZodSafeParseResult<StoryChronology> = storyChronologySchema.safeParse(value);
  if (!result.success) {
    throw new ChronologyParseError(
      'invalid-shape',
      `${fileName} 의 형식이 올바르지 않습니다. ${describeShapeError(result.error)}`,
      result.error,
    );
  }

  return result.data;
}

export function parseStoryChronology(text: string, fileName: string): StoryChronology {
  return checkChronologyShape(loadChronologyYaml(text, fileName), fileName);
}

function orderAgo(ago: StoryAgo): StoryAgo {
  return {
    ...(ago.years === undefined ? {} : { years: ago.years }),
    ...(ago.months === undefined ? {} : { months: ago.months }),
    ...(ago.days === undefined ? {} : { days: ago.days }),
  };
}

function orderWhen(when: ChronologyWhen): ChronologyWhen {
  return {
    ...(when.day === undefined ? {} : { day: when.day }),
    ...(when.before === undefined ? {} : { before: orderAgo(when.before) }),
    ...(when.clock === undefined ? {} : { clock: when.clock }),
    ...(when.part === undefined ? {} : { part: when.part }),
    ...(when.until === undefined ? {} : { until: when.until }),
  };
}

function orderScene(scene: ChronologyScene): ChronologyScene {
  return {
    scene: scene.scene,
    ...(scene.day === undefined ? {} : { day: scene.day }),
    ...(scene.before === undefined ? {} : { before: orderAgo(scene.before) }),
    ...(scene.aside === undefined ? {} : { aside: scene.aside }),
    from: scene.from,
  };
}

function orderEvent(event: ChronologyEvent): ChronologyEvent {
  return {
    id: event.id,
    when: orderWhen(event.when),
    what: event.what,
    ...(event.who === undefined || event.who.length === 0 ? {} : { who: [...event.who] }),
    ...(event.place === undefined ? {} : { place: event.place }),
    ...(event.knows === undefined || event.knows.length === 0 ? {} : { knows: [...event.knows] }),
    ...(event.learns === undefined || event.learns.length === 0
      ? {}
      : { learns: event.learns.map(({ who, scene }) => ({ who, scene })) }),
    ...(event.reveal === undefined ? {} : { reveal: event.reveal }),
    ...(event.tell === true ? { tell: true } : {}),
    from: event.from,
  };
}

export function serializeStoryChronology(chronology: StoryChronology): string {
  const valid: StoryChronology = checkChronologyShape(chronology, STORYBOARD_RELATIVE_PATHS.chronology);

  return yaml.dump(
    {
      ...(valid.dayOne === undefined ? {} : { dayOne: valid.dayOne }),
      ...(valid.date === undefined ? {} : { date: valid.date }),
      scenes: valid.scenes.map(orderScene),
      events: valid.events.map(orderEvent),
    },
    { lineWidth: -1, noRefs: true, sortKeys: false },
  );
}
