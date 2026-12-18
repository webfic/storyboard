import { z } from 'zod';

import { parseJsonArray } from '#contracts/contracts/aiResponseParser';

export interface ProposedOffscreenEntry {
  readonly who: string;
  readonly beat: number;
  readonly place?: string;
  readonly doing: string;
  readonly known: boolean | number;
}

interface Proposal {
  who: string;
  beat: number;
  place?: string | null;
  doing: string;
  known?: boolean | number | string | null;
}

const proposalSchema: z.ZodType<Proposal> = z.object({
  who: z.string(),
  beat: z.number().int().positive(),
  place: z.string().nullable().optional(),
  doing: z.string(),
  known: z.union([z.boolean(), z.number(), z.string()]).nullable().optional(),
});

function readKnown(known: Proposal['known']): boolean | number {
  if (typeof known === 'number' && Number.isInteger(known) && known > 0) {
    return known;
  }

  return known === true || known === 'true';
}

export function coerceProposedOffscreenEntries(rawText: string): ProposedOffscreenEntry[] {
  return (parseJsonArray(rawText) ?? []).flatMap((item): ProposedOffscreenEntry[] => {
    const parsed: z.ZodSafeParseResult<Proposal> = proposalSchema.safeParse(item);
    if (!parsed.success) {
      return [];
    }

    const who: string = parsed.data.who.trim();
    const doing: string = parsed.data.doing.trim();
    const place: string | undefined = parsed.data.place?.trim();
    if (who.length === 0 || doing.length === 0) {
      return [];
    }

    return [
      {
        who,
        beat: parsed.data.beat,
        ...(place === undefined || place.length === 0 ? {} : { place }),
        doing,
        known: readKnown(parsed.data.known),
      },
    ];
  });
}
