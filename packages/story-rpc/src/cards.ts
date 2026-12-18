import {
  type CardType,
  type CharacterRole,
  cardTypes,
  cardSectionIds,
  characterRoles,
} from '@storyboard/story-format';
import { z } from 'zod';
import { uriStringSchema } from '#rpc/atoms';
import {
  CardPendingOrigin,
  CardPendingChangeView,
  type CardViewLine,
  type CardViewSection,
} from '@storyboard/story-contracts';

export interface CardsListRequestPayload {
  type?: CardType;
}
export const cardsListRequestPayloadSchema: z.ZodType<CardsListRequestPayload> = z.object({
  type: z.enum(cardTypes).optional(),
});
export interface CardsDeleteRequestPayload {
  uri: string;
}
export const cardsDeleteRequestPayloadSchema: z.ZodType<CardsDeleteRequestPayload> = z.object({
  uri: uriStringSchema,
});
interface CardSummary {
  type: CardType;
  id: string;
  name: string;
  uri: string;
  description?: string;
  error?: string;
  role?: CharacterRole;
}
const cardSummarySchema: z.ZodType<CardSummary> = z.object({
  type: z.enum(cardTypes),
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  uri: uriStringSchema,
  description: z.string().optional(),
  error: z.string().optional(),
  role: z.enum(characterRoles).optional(),
});
export interface CardsListResponsePayload {
  cards: CardSummary[];
}
export const cardsListResponsePayloadSchema: z.ZodType<CardsListResponsePayload> = z.object({
  cards: z.array(cardSummarySchema),
});
export interface CardsDeleteResponsePayload {
  [key: string]: never;
}
export const cardsDeleteResponsePayloadSchema: z.ZodType<CardsDeleteResponsePayload> = z.object({});
export const cardPendingOrigins: readonly [CardPendingOrigin, ...CardPendingOrigin[]] = [
  'studio',
  'interview',
  'absorb',
];
const cardViewLineSchema: z.ZodType<CardViewLine> = z.object({
  text: z.string(),
  label: z.string().optional(),
});
const cardViewSectionSchema: z.ZodType<CardViewSection> = z.object({
  id: z.enum(cardSectionIds),
  label: z.string(),
  lines: z.array(cardViewLineSchema).readonly(),
});
const cardPendingChangeViewSchema: z.ZodType<CardPendingChangeView> = z.object({
  origin: z.enum(cardPendingOrigins),
  summary: z.string(),
  sections: z.array(cardViewSectionSchema),
});
export interface CardsPendingRequestPayload {
  slug: string;
}
export const cardsPendingRequestPayloadSchema: z.ZodType<CardsPendingRequestPayload> = z.object({
  slug: z.string().trim().min(1),
});
export interface CardsPendingListResponsePayload {
  ok: boolean;
  message?: string;
  changes: CardPendingChangeView[];
}
export const cardsPendingListResponsePayloadSchema: z.ZodType<CardsPendingListResponsePayload> =
  z.object({
    ok: z.boolean(),
    message: z.string().optional(),
    changes: z.array(cardPendingChangeViewSchema),
  });
export interface CardsPendingSettleResponsePayload {
  ok: boolean;
  message: string;
}
export const cardsPendingSettleResponsePayloadSchema: z.ZodType<CardsPendingSettleResponsePayload> =
  z.object({
    ok: z.boolean(),
    message: z.string(),
  });

export type CodexCardKind = 'character' | 'background' | 'narrator';
const codexCardKinds: readonly [CodexCardKind, ...CodexCardKind[]] = ['character', 'background', 'narrator'];
const cardSlugSchema: z.ZodString = z.string().trim().min(1);

export interface CardsViewRequestPayload {
  slug: string;
}
export const cardsViewRequestPayloadSchema: z.ZodType<CardsViewRequestPayload> = z.object({
  slug: cardSlugSchema,
});
export interface CodexCardView {
  kind: CodexCardKind;
  slug: string;
  name: string;
  facts: string[];
  sections: CardViewSection[];
}
const codexCardViewSchema: z.ZodType<CodexCardView> = z.object({
  kind: z.enum(codexCardKinds),
  slug: cardSlugSchema,
  name: z.string(),
  facts: z.array(z.string()),
  sections: z.array(cardViewSectionSchema),
});
export interface CardsViewResponsePayload {
  view?: CodexCardView;
}
export const cardsViewResponsePayloadSchema: z.ZodType<CardsViewResponsePayload> = z.object({
  view: codexCardViewSchema.optional(),
});

export interface CardsRenameRequestPayload {
  type: CardType;
  fromSlug: string;
  toSlug: string;
}
export const cardsRenameRequestPayloadSchema: z.ZodType<CardsRenameRequestPayload> = z.object({
  type: z.enum(cardTypes),
  fromSlug: cardSlugSchema,
  toSlug: cardSlugSchema,
});
export interface CardsRenameResponsePayload {
  slug: string;
  rewrittenCount: number;
}
export const cardsRenameResponsePayloadSchema: z.ZodType<CardsRenameResponsePayload> = z.object({
  slug: cardSlugSchema,
  rewrittenCount: z.number().int().nonnegative(),
});

export interface CardsRelationsRequestPayload {
  [key: string]: never;
}
export const cardsRelationsRequestPayloadSchema: z.ZodType<CardsRelationsRequestPayload> = z.object({});
export interface CodexRelationPerson {
  id: string;
  slug: string;
  name: string;
  role?: CharacterRole;
}
export interface CodexRelation {
  fromId: string;
  toId: string;
  text: string;
}
export interface CardsRelationsResponsePayload {
  people: CodexRelationPerson[];
  relations: CodexRelation[];
}
export const cardsRelationsResponsePayloadSchema: z.ZodType<CardsRelationsResponsePayload> = z.object({
  people: z.array(
    z.object({
      id: z.string().trim().min(1),
      slug: cardSlugSchema,
      name: z.string(),
      role: z.enum(characterRoles).optional(),
    }),
  ),
  relations: z.array(
    z.object({
      fromId: z.string().trim().min(1),
      toId: z.string().trim().min(1),
      text: z.string(),
    }),
  ),
});

export interface CardsNarratorsRequestPayload {
  [key: string]: never;
}
export const cardsNarratorsRequestPayloadSchema: z.ZodType<CardsNarratorsRequestPayload> = z.object({});
export interface CodexNarrator {
  slug: string;
  name: string;
}
export interface CardsNarratorsResponsePayload {
  narrators: CodexNarrator[];
}
export const cardsNarratorsResponsePayloadSchema: z.ZodType<CardsNarratorsResponsePayload> = z.object({
  narrators: z.array(z.object({ slug: cardSlugSchema, name: z.string() })),
});
