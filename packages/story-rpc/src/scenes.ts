import { z } from 'zod';
import { SceneListItem } from '@storyboard/story-contracts';
import { uriStringSchema } from '#rpc/atoms';

export interface ScenesListRequestPayload {
  [key: string]: never;
}
export const scenesListRequestPayloadSchema: z.ZodType<ScenesListRequestPayload> = z.object({});
const sceneListItemSchema: z.ZodType<SceneListItem> = z.object({
  stem: z.string().trim().min(1),
  order: z.number().int(),
  slug: z.string().trim().min(1),
  id: z.string().trim().min(1).optional(),
  thread: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).optional(),
  sceneUri: uriStringSchema,
  draftUri: uriStringSchema.optional(),
  status: z.enum(['ready', 'stale', 'missing']),
  sceneMtime: z.number(),
  draftMtime: z.number().optional(),
  outlineStale: z.boolean().optional(),
});
export interface ScenesListResponsePayload {
  scenes: SceneListItem[];
}
export const scenesListResponsePayloadSchema: z.ZodType<ScenesListResponsePayload> = z.object({
  scenes: z.array(sceneListItemSchema),
});
export interface ScenesGenerateDraftRequestPayload {
  uri: string;
}
export const scenesGenerateDraftRequestPayloadSchema: z.ZodType<ScenesGenerateDraftRequestPayload> =
  z.object({
    uri: uriStringSchema,
  });
export interface ScenesGenerateDraftResponsePayload {
  [key: string]: never;
}
export const scenesGenerateDraftResponsePayloadSchema: z.ZodType<ScenesGenerateDraftResponsePayload> =
  z.object({});
