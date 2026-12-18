import {
  compositionKinds,
  pointOfViews,
  type CompositionKind,
  type PointOfView,
} from '@storyboard/story-format';
import { z } from 'zod';

const optionalTextSchema: z.ZodOptional<z.ZodString> = z.string().trim().min(1).optional();

export interface WorkspaceCreateRequestPayload {
  name: string;
  genre?: string;
  audience?: string;
  pov?: PointOfView;
  composition?: CompositionKind;
  targetWordCount?: number;
  concept?: string;
}
export const workspaceCreateRequestPayloadSchema: z.ZodType<WorkspaceCreateRequestPayload> = z.object({
  name: z.string().trim().min(1),
  genre: optionalTextSchema,
  audience: optionalTextSchema,
  pov: z.enum(pointOfViews).optional(),
  composition: z.enum(compositionKinds).optional(),
  targetWordCount: z.number().int().positive().optional(),
  concept: optionalTextSchema,
});

export interface WorkspaceCreateResponsePayload {
  name: string;
}
export const workspaceCreateResponsePayloadSchema: z.ZodType<WorkspaceCreateResponsePayload> = z.object({
  name: z.string(),
});
