import { z } from 'zod';

import type {
  ChronologyBoard,
  ChronologyBoardDay,
  ChronologyBoardFinding,
  ChronologyBoardItem,
  ChronologyBoardPerson,
  ChronologyBoardPlace,
  ChronologyBoardScene,
} from '@storyboard/story-contracts';

const relativePathSchema: z.ZodType<string> = z
  .string()
  .trim()
  .min(1)
  .refine((path) => !path.startsWith('/') && !path.split(/[\\/]/).includes('..'), {
    message: '작품 폴더 안의 상대 경로여야 합니다.',
  });

const chronologyBoardPlaceSchema: z.ZodType<ChronologyBoardPlace> = z.object({
  name: z.string(),
  path: z.string().optional(),
});

const chronologyBoardItemSchema: z.ZodType<ChronologyBoardItem> = z.object({
  kind: z.enum(['scene', 'event']),
  id: z.string(),
  title: z.string(),
  time: z.string(),
  who: z.array(z.string()),
  place: chronologyBoardPlaceSchema.optional(),
  isFlashback: z.boolean(),
  isAgent: z.boolean(),
  revealedIn: z.string().optional(),
  path: z.string().optional(),
});

const chronologyBoardDaySchema: z.ZodType<ChronologyBoardDay> = z.object({
  label: z.string(),
  items: z.array(chronologyBoardItemSchema),
});

const chronologyBoardPersonSchema: z.ZodType<ChronologyBoardPerson> = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string().optional(),
});

const chronologyBoardSceneSchema: z.ZodType<ChronologyBoardScene> = z.object({
  stem: z.string(),
  title: z.string(),
  path: z.string(),
});

const chronologyBoardFindingSchema: z.ZodType<ChronologyBoardFinding> = z.object({
  isConflict: z.boolean(),
  message: z.string(),
});

const chronologyBoardSchema: z.ZodType<ChronologyBoard> = z.object({
  exists: z.boolean(),
  dayOne: z.string().optional(),
  date: z.string().optional(),
  days: z.array(chronologyBoardDaySchema),
  people: z.array(chronologyBoardPersonSchema),
  unplaced: z.array(chronologyBoardSceneSchema),
  findings: z.array(chronologyBoardFindingSchema),
  chronologyPath: z.string(),
});

export interface ChronologyBoardRequestPayload {
  [key: string]: never;
}

export const chronologyBoardRequestPayloadSchema: z.ZodType<ChronologyBoardRequestPayload> = z.object({});

export interface ChronologyBoardResponsePayload {
  ok: boolean;
  message?: string;
  board?: ChronologyBoard;
}

export const chronologyBoardResponsePayloadSchema: z.ZodType<ChronologyBoardResponsePayload> = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  board: chronologyBoardSchema.optional(),
});

export interface ChronologyOpenRequestPayload {
  path: string;
}

export const chronologyOpenRequestPayloadSchema: z.ZodType<ChronologyOpenRequestPayload> = z.object({
  path: relativePathSchema,
});

export interface ChronologyOpenResponsePayload {
  ok: boolean;
  message?: string;
}

export const chronologyOpenResponsePayloadSchema: z.ZodType<ChronologyOpenResponsePayload> = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
});
