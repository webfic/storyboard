import { type CardType, cardTypes } from '#model/format/card';
import { z } from 'zod';
import { uriStringSchema } from '#model/rpc/atoms';
import { CardPendingOrigin, CardPendingChangeView } from '#model/records/sidebarCards';
import type { CardViewLine, CardViewSection } from '#model/records/cardView';
import { cardSectionIds } from '#model/element/facet';

export interface CardsListRequestPayload {
  type?: CardType;
}
export const cardsListRequestPayloadSchema: z.ZodType<CardsListRequestPayload> = z.object({
  type: z.enum(cardTypes).optional(),
});
export interface CardsOpenRequestPayload {
  uri: string;
}
export const cardsOpenRequestPayloadSchema: z.ZodType<CardsOpenRequestPayload> = z.object({
  uri: uriStringSchema,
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
}
const cardSummarySchema: z.ZodType<CardSummary> = z.object({
  type: z.enum(cardTypes),
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  uri: uriStringSchema,
});
export interface CardsListResponsePayload {
  cards: CardSummary[];
}
export const cardsListResponsePayloadSchema: z.ZodType<CardsListResponsePayload> = z.object({
  cards: z.array(cardSummarySchema),
});
export interface CardsOpenResponsePayload {
  [key: string]: never;
}
export const cardsOpenResponsePayloadSchema: z.ZodType<CardsOpenResponsePayload> = z.object({});
export interface CardsDeleteResponsePayload {
  [key: string]: never;
}
export const cardsDeleteResponsePayloadSchema: z.ZodType<CardsDeleteResponsePayload> = z.object({});
export interface CardsViewerActionRequestPayload {
  [key: string]: never;
}
export const cardsViewerActionRequestPayloadSchema: z.ZodType<CardsViewerActionRequestPayload> =
  z.object({});
export interface CardsViewerActionResponsePayload {
  [key: string]: never;
}
export const cardsViewerActionResponsePayloadSchema: z.ZodType<CardsViewerActionResponsePayload> =
  z.object({});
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
