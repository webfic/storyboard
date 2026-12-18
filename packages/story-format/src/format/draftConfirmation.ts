import { z } from 'zod';

import { storyStateSectionLabels, type StoryStateEntry, type StoryStateSection } from '#format/format/storyState';

export type ConfirmationOrigin =
  | { readonly kind: 'beat'; readonly beat: number }
  | { readonly kind: 'card' }
  | { readonly kind: 'chronology' }
  | { readonly kind: 'taken' }
  | { readonly kind: 'secret' }
  | { readonly kind: 'new' };

export interface DraftConfirmationItem {
  readonly id: string;
  readonly section: StoryStateSection;
  readonly text: string;
  readonly witnesses?: readonly string[];
  readonly when?: string;
  readonly at?: number;
  readonly origin: ConfirmationOrigin;
}

export interface ItemConfirmationQuestion {
  readonly kind: 'item';
  readonly id: string;
  readonly item: DraftConfirmationItem;
}

export interface MotifConfirmationQuestion {
  readonly kind: 'motifs';
  readonly id: string;
  readonly items: readonly DraftConfirmationItem[];
}

export type ConfirmationQuestion = ItemConfirmationQuestion | MotifConfirmationQuestion;

export interface ReceivedConfirmation {
  readonly scene: string;
  readonly item: string;
}

export interface DraftConfirmationBook {
  readonly scene: string;
  readonly open: readonly ConfirmationQuestion[];
  readonly passed: readonly DraftConfirmationItem[];
  readonly dropped: readonly DraftConfirmationItem[];
  readonly isReviewed: boolean;
  readonly received?: readonly ReceivedConfirmation[];
}

export interface ConfirmationSplit {
  readonly passed: readonly DraftConfirmationItem[];
  readonly questions: readonly ConfirmationQuestion[];
  readonly hidden: readonly DraftConfirmationItem[];
}

export const motifQuestionId: string = 'motifs';

const sectionSchema: z.ZodType<StoryStateSection> = z.enum(['facts', 'relations', 'revealed', 'motifs']);

const originSchema: z.ZodType<ConfirmationOrigin> = z.union([
  z.object({ kind: z.literal('beat'), beat: z.number().int().positive() }),
  z.object({ kind: z.enum(['card', 'chronology', 'taken', 'secret', 'new']) }),
]);

const itemSchema: z.ZodType<DraftConfirmationItem> = z.object({
  id: z.string().min(1),
  section: sectionSchema,
  text: z.string().min(1),
  witnesses: z.array(z.string()).readonly().optional(),
  when: z.string().optional(),
  at: z.number().int().positive().optional(),
  origin: originSchema,
});

const questionSchema: z.ZodType<ConfirmationQuestion> = z.union([
  z.object({ kind: z.literal('item'), id: z.string().min(1), item: itemSchema }),
  z.object({ kind: z.literal('motifs'), id: z.string().min(1), items: z.array(itemSchema).readonly() }),
]);

const bookSchema: z.ZodType<DraftConfirmationBook> = z.object({
  scene: z.string().min(1),
  open: z.array(questionSchema).readonly(),
  passed: z.array(itemSchema).readonly(),
  dropped: z.array(itemSchema).readonly(),
  isReviewed: z.boolean(),
  received: z.array(z.object({ scene: z.string().min(1), item: z.string().min(1) })).readonly().optional(),
});

const beatOriginPattern: RegExp = /^(?:beat|비트)\s*(\d+)$/i;

const namedOrigins: Readonly<Record<string, ConfirmationOrigin>> = {
  card: { kind: 'card' },
  chronology: { kind: 'chronology' },
  taken: { kind: 'taken' },
  secret: { kind: 'secret' },
  new: { kind: 'new' },
};

export function readConfirmationOrigin(raw: string | undefined): ConfirmationOrigin {
  const text: string = (raw ?? '').trim().toLowerCase();
  const beat: RegExpExecArray | null = beatOriginPattern.exec(text);
  if (beat !== null && Number(beat[1]) > 0) {
    return { kind: 'beat', beat: Number(beat[1]) };
  }
  return namedOrigins[text] ?? { kind: 'new' };
}

export function describeConfirmationOrigin(origin: ConfirmationOrigin): string {
  const labels: Readonly<Record<ConfirmationOrigin['kind'], string>> = {
    beat: origin.kind === 'beat' ? `비트 ${origin.beat}` : '비트',
    card: '카드',
    chronology: '연대기',
    taken: '앞에서 받은 것',
    secret: '밝히지 않은 일',
    new: '초고가 새로 정함',
  };
  return labels[origin.kind];
}

export function splitConfirmationItems(items: readonly DraftConfirmationItem[]): ConfirmationSplit {
  const fresh: readonly DraftConfirmationItem[] = items.filter(({ origin }) => origin.kind === 'new');
  const motifs: readonly DraftConfirmationItem[] = fresh.filter(({ section }) => section === 'motifs');
  const singles: readonly DraftConfirmationItem[] =
    motifs.length > 1 ? fresh.filter(({ section }) => section !== 'motifs') : fresh;

  return {
    passed: items.filter(({ origin }) => origin.kind !== 'new' && origin.kind !== 'secret'),
    questions: [
      ...singles.map((item): ConfirmationQuestion => ({ kind: 'item', id: item.id, item })),
      ...(motifs.length > 1 ? [{ kind: 'motifs', id: motifQuestionId, items: motifs } satisfies MotifConfirmationQuestion] : []),
    ],
    hidden: items.filter(({ origin }) => origin.kind === 'secret'),
  };
}

export function confirmationEntry(item: DraftConfirmationItem, sceneOrder: number): StoryStateEntry {
  return {
    section: item.section,
    text: item.text,
    throughScene: sceneOrder,
    ...(item.witnesses === undefined || item.witnesses.length === 0 ? {} : { witnesses: item.witnesses }),
  };
}

export function describeConfirmationItem(item: DraftConfirmationItem, nameOf: (id: string) => string): string {
  const witnesses: string =
    item.witnesses === undefined || item.witnesses.length === 0 ? '' : ` (아는 인물: ${item.witnesses.map(nameOf).join(', ')})`;
  return `${storyStateSectionLabels[item.section]}: ${item.text}${witnesses}`;
}

export function parseDraftConfirmationBook(text: string): DraftConfirmationBook | undefined {
  try {
    const parsed: z.ZodSafeParseResult<DraftConfirmationBook> = bookSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function serializeDraftConfirmationBook(book: DraftConfirmationBook): string {
  return `${JSON.stringify(book, null, 2)}\n`;
}
