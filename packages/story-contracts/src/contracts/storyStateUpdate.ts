import { z } from 'zod';

import { hasForeignScript, type StoryStateSection } from '@storyboard/story-format';

import { parseJsonObject } from '#contracts/contracts/aiResponseParser';

export const storyStateUpdateSections: readonly [StoryStateSection, ...StoryStateSection[]] = [
  'facts',
  'relations',
  'revealed',
  'motifs',
];

export interface StoryStateUpdateItem {
  readonly section: StoryStateSection;
  readonly text: string;
  readonly witnesses?: readonly string[];
  readonly origin?: string;
  readonly at?: number;
  readonly when?: string;
}

type ReadItem = Omit<StoryStateUpdateItem, 'section'>;

interface TaggedItem {
  text: string;
  witnesses?: unknown[];
  from?: unknown;
  at?: unknown;
  when?: unknown;
}

const taggedItemSchema: z.ZodType<TaggedItem> = z.object({
  text: z.string(),
  witnesses: z.array(z.unknown()).optional(),
  from: z.unknown().optional(),
  at: z.unknown().optional(),
  when: z.unknown().optional(),
});

function readPlace(raw: unknown): number | undefined {
  const value: number = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.replace(/\D+/g, '')) : Number.NaN;
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

function readWords(raw: unknown): string | undefined {
  const text: string = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : '';
  return text.length === 0 ? undefined : text;
}

function readTaggedItem(item: unknown): ReadItem | undefined {
  if (typeof item === 'string') {
    return { text: item.trim() };
  }

  const tagged: z.ZodSafeParseResult<TaggedItem> = taggedItemSchema.safeParse(item);
  if (!tagged.success) {
    return undefined;
  }

  const witnesses: string[] = (tagged.data.witnesses ?? [])
    .flatMap((name) => (typeof name === 'string' ? [name.trim()] : []))
    .filter((name) => name.length > 0);
  const origin: string | undefined = readWords(tagged.data.from);
  const at: number | undefined = readPlace(tagged.data.at);
  const when: string | undefined = readWords(tagged.data.when);

  return {
    text: tagged.data.text.trim(),
    ...(witnesses.length > 0 ? { witnesses } : {}),
    ...(origin === undefined ? {} : { origin }),
    ...(at === undefined ? {} : { at }),
    ...(when === undefined ? {} : { when }),
  };
}

type SectionList = unknown[] | undefined;

const sectionListSchema: z.ZodType<SectionList> = z.array(z.unknown()).optional();
const maxItemsPerSection: number = 5;
const maxItemLength: number = 200;

function coerceSectionItems(raw: unknown, section: StoryStateSection): StoryStateUpdateItem[] {
  const parsed: z.ZodSafeParseResult<unknown[] | undefined> = sectionListSchema.safeParse(raw);
  if (!parsed.success || !parsed.data) {
    return [];
  }

  return parsed.data
    .flatMap((item) => {
      const tagged: ReturnType<typeof readTaggedItem> = readTaggedItem(item);
      return tagged === undefined ? [] : [tagged];
    })
    .filter((item) => item.text.length > 0 && !hasForeignScript(item.text))
    .slice(0, maxItemsPerSection)
    .map((item) => ({ ...item, section, text: item.text.slice(0, maxItemLength) }));
}

export function coerceStoryStateUpdate(rawText: string): StoryStateUpdateItem[] {
  const parsed: Record<string, unknown> | null = parseJsonObject(rawText);
  if (!parsed) {
    return [];
  }

  return storyStateUpdateSections.flatMap((section) =>
    coerceSectionItems(parsed[section], section),
  );
}
