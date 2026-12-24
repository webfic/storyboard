import type { ParagraphRewrite } from '@storyboard/story-contracts';
import type { ParagraphSpan } from '#drafts/pipeline/beatLocations';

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
