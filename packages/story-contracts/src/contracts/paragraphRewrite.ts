import { z } from 'zod';

import { parseJsonArray } from '#contracts/contracts/aiResponseParser';

export interface ParagraphRewrite {
  readonly paragraph: number;
  readonly text: string;
}

interface ParagraphRewriteAnswer {
  readonly n: number;
  readonly text: string;
}

const paragraphRewriteAnswerSchema: z.ZodType<ParagraphRewriteAnswer> = z.object({
  n: z.number().int().min(1),
  text: z.string(),
});

function withoutOwnNumber(answer: ParagraphRewriteAnswer): string {
  const text: string = answer.text.trim();
  const ownNumber: string = `[${answer.n}]`;
  return text.startsWith(ownNumber) ? text.slice(ownNumber.length).trim() : text;
}

export function coerceParagraphRewrites(
  rawText: string,
  paragraphCount: number,
): ParagraphRewrite[] | undefined {
  const parsedArray: unknown[] | null = parseJsonArray(rawText);
  if (parsedArray === null) {
    return undefined;
  }

  const rewrites: Map<number, ParagraphRewrite> = new Map<number, ParagraphRewrite>();

  for (const item of parsedArray) {
    const parsed: z.ZodSafeParseResult<ParagraphRewriteAnswer> =
      paragraphRewriteAnswerSchema.safeParse(item);
    const isUsable: boolean =
      parsed.success && parsed.data.n <= paragraphCount && !rewrites.has(parsed.data.n);

    if (parsed.success && isUsable) {
      rewrites.set(parsed.data.n, {
        paragraph: parsed.data.n,
        text: withoutOwnNumber(parsed.data),
      });
    }
  }

  const namesNoParagraph: boolean = parsedArray.length > 0 && rewrites.size === 0;
  return namesNoParagraph ? undefined : [...rewrites.values()];
}
