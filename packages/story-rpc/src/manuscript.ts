import { z } from 'zod';

export type ManuscriptUnavailableReason = 'no-work' | 'not-assembled' | 'failed';

export interface ManuscriptExportRequestPayload {
  [key: string]: never;
}
export const manuscriptExportRequestPayloadSchema: z.ZodType<ManuscriptExportRequestPayload> = z.object({});

export interface ManuscriptExportResponsePayload {
  isReady: boolean;
  projectName?: string;
  markdown?: string;
  reason?: ManuscriptUnavailableReason;
  message?: string;
}
export const manuscriptExportResponsePayloadSchema: z.ZodType<ManuscriptExportResponsePayload> = z.object({
  isReady: z.boolean(),
  projectName: z.string().optional(),
  markdown: z.string().optional(),
  reason: z.enum(['no-work', 'not-assembled', 'failed']).optional(),
  message: z.string().optional(),
});
