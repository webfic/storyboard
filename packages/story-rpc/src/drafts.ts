import { z } from 'zod';

const sceneStemSchema: z.ZodString = z.string().trim().min(1);

export interface DraftsReadRequestPayload {
  sceneStem: string;
}
export const draftsReadRequestPayloadSchema: z.ZodType<DraftsReadRequestPayload> = z.object({
  sceneStem: sceneStemSchema,
});
export interface DraftsReadResponsePayload {
  exists: boolean;
  body: string;
  generatedAt?: string;
  model?: string;
  warnings: string[];
}
export const draftsReadResponsePayloadSchema: z.ZodType<DraftsReadResponsePayload> = z.object({
  exists: z.boolean(),
  body: z.string(),
  generatedAt: z.string().optional(),
  model: z.string().optional(),
  warnings: z.array(z.string()),
});

export interface DraftsSaveRequestPayload {
  sceneStem: string;
  body: string;
}
export const draftsSaveRequestPayloadSchema: z.ZodType<DraftsSaveRequestPayload> = z.object({
  sceneStem: sceneStemSchema,
  body: z.string(),
});
export type DraftSaveStatus = 'saved' | 'unchanged' | 'missing';
export interface DraftsSaveResponsePayload {
  status: DraftSaveStatus;
}
export const draftsSaveResponsePayloadSchema: z.ZodType<DraftsSaveResponsePayload> = z.object({
  status: z.enum(['saved', 'unchanged', 'missing']),
});

export type DraftCheckKind = 'grammar' | 'continuity' | 'consistency' | 'slop';
export type DraftFindingSeverity = 'error' | 'warning' | 'info';
export interface DraftsCheckRequestPayload {
  sceneStem: string;
  kind: DraftCheckKind;
  text: string;
}
export const draftsCheckRequestPayloadSchema: z.ZodType<DraftsCheckRequestPayload> = z.object({
  sceneStem: sceneStemSchema,
  kind: z.enum(['grammar', 'continuity', 'consistency', 'slop']),
  text: z.string(),
});
export interface DraftFinding {
  start: number;
  end: number;
  kind: DraftCheckKind;
  message: string;
  severity: DraftFindingSeverity;
  suggestion?: string;
}
const draftFindingSchema: z.ZodType<DraftFinding> = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  kind: z.enum(['grammar', 'continuity', 'consistency', 'slop']),
  message: z.string(),
  severity: z.enum(['error', 'warning', 'info']),
  suggestion: z.string().optional(),
});
export interface DraftsCheckResponsePayload {
  findings: DraftFinding[];
}
export const draftsCheckResponsePayloadSchema: z.ZodType<DraftsCheckResponsePayload> = z.object({
  findings: z.array(draftFindingSchema),
});

export interface DraftsCompleteRequestPayload {
  sceneStem: string;
  prefix: string;
}
export const draftsCompleteRequestPayloadSchema: z.ZodType<DraftsCompleteRequestPayload> = z.object(
  {
    sceneStem: sceneStemSchema,
    prefix: z.string(),
  },
);
export interface DraftsCompleteResponsePayload {
  text: string;
}
export const draftsCompleteResponsePayloadSchema: z.ZodType<DraftsCompleteResponsePayload> =
  z.object({ text: z.string() });

export interface ScenesChaptersRequestPayload {
  [key: string]: never;
}
export const scenesChaptersRequestPayloadSchema: z.ZodType<ScenesChaptersRequestPayload> =
  z.object({});
export interface SceneChapter {
  title: string;
  stems: string[];
}
export interface ScenesChaptersResponsePayload {
  chapters: SceneChapter[];
}
export const scenesChaptersResponsePayloadSchema: z.ZodType<ScenesChaptersResponsePayload> =
  z.object({
    chapters: z.array(z.object({ title: z.string(), stems: z.array(sceneStemSchema) })),
  });
