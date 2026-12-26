import { AiProviderError, type ParagraphRewrite } from '@storyboard/story-contracts';
import {
  numberParagraphsForPrompt,
  splitDraftParagraphs,
  type ParagraphSpan,
} from '#drafts/pipeline/beatLocations';

export interface NumberedParagraphs {
  readonly numberedParagraphs: string;
  readonly paragraphCount: number;
}

export function applyParagraphRewrites(
  text: string,
  paragraphs: readonly ParagraphSpan[],
  rewrites: readonly ParagraphRewrite[],
): string {
  const textByParagraph: ReadonlyMap<number, string> = new Map(
    rewrites.map((rewrite) => [rewrite.paragraph, rewrite.text] as const),
  );
  let rewritten: string = '';
  let copiedUntil: number = 0;

  paragraphs.forEach((paragraph, index) => {
    const replacement: string | undefined = textByParagraph.get(index + 1);
    if (replacement === undefined) {
      return;
    }

    const isRemoved: boolean = replacement.length === 0;
    const nextParagraphStart: number = paragraphs[index + 1]?.start ?? text.length;
    rewritten += text.slice(copiedUntil, paragraph.start) + replacement;
    copiedUntil = isRemoved ? nextParagraphStart : paragraph.end;
  });

  return rewritten + text.slice(copiedUntil);
}

export function insertParagraphs(
  text: string,
  paragraphs: readonly ParagraphSpan[],
  additions: readonly ParagraphRewrite[],
): string {
  const additionByParagraph: ReadonlyMap<number, string> = new Map(
    additions.map((addition) => [addition.paragraph, addition.text] as const),
  );
  let filled: string = '';
  let copiedUntil: number = 0;

  paragraphs.forEach((paragraph, index) => {
    const addition: string = additionByParagraph.get(index + 1) ?? '';
    if (addition.length === 0) {
      return;
    }

    filled += `${text.slice(copiedUntil, paragraph.end)}\n\n${addition}`;
    copiedUntil = paragraph.end;
  });

  return filled + text.slice(copiedUntil);
}

export function isAnswerLostAtOutputLimit(error: unknown): boolean {
  return error instanceof AiProviderError && error.code === 'output-limit';
}

export async function rewriteParagraphs(
  text: string,
  requestRewrites: (
    numbered: NumberedParagraphs,
  ) => Promise<readonly ParagraphRewrite[] | undefined>,
  applyAnswer: typeof applyParagraphRewrites = applyParagraphRewrites,
): Promise<string | undefined> {
  const paragraphs: readonly ParagraphSpan[] = splitDraftParagraphs(text);

  try {
    const rewrites: readonly ParagraphRewrite[] | undefined = await requestRewrites({
      numberedParagraphs: numberParagraphsForPrompt(text, paragraphs),
      paragraphCount: paragraphs.length,
    });
    return rewrites === undefined ? undefined : applyAnswer(text, paragraphs, rewrites);
  } catch (error) {
    if (isAnswerLostAtOutputLimit(error)) {
      return undefined;
    }
    throw error;
  }
}
