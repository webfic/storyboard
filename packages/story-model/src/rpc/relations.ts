import { z } from 'zod';
import type { RelationLink } from '@storyboard/story-format';
import { RelationListCharacter } from '#model/records/relationRoster';
import { uriStringSchema } from '#model/rpc/atoms';

export interface RelationsListRequestPayload {
  [key: string]: never;
}
export const relationsListRequestPayloadSchema: z.ZodType<RelationsListRequestPayload> = z.object(
  {},
);
const relationListItemRelationSchema: z.ZodType<RelationLink> = z.object({
  target: z.string().trim().min(1),
  type: z.string().trim().min(1),
});
const relationListCharacterSchema: z.ZodType<RelationListCharacter> = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  role: z.string().trim().min(1).optional(),
  uri: uriStringSchema,
  relations: z.array(relationListItemRelationSchema),
});
export interface RelationsListResponsePayload {
  characters: RelationListCharacter[];
}
export const relationsListResponsePayloadSchema: z.ZodType<RelationsListResponsePayload> = z.object(
  {
    characters: z.array(relationListCharacterSchema),
  },
);
