import { commonHangulSyllables } from '#drafts/pipeline/commonHangulSyllables';

export interface BrokenHangulSpan {
  readonly index: number;
  readonly text: string;
  readonly excerpt: string;
}

const excerptRadius: number = 15;
const compatibilityJamoRunPattern: RegExp = /[ㄱ-ㆎ]+/g;
const shortestExpressiveJamoRunLength: number = 2;
const wordCharacterPattern: RegExp = /[\p{L}\p{N}]/u;

function extractExcerpt(text: string, index: number, length: number): string {
  return text
    .slice(Math.max(0, index - excerptRadius), index + length + excerptRadius)
    .replace(/\s+/g, ' ')
    .trim();
}

export function findBrokenHangulSpans(text: string): BrokenHangulSpan[] {
  const spans: BrokenHangulSpan[] = [];

  for (const match of text.matchAll(compatibilityJamoRunPattern)) {
    const index: number = match.index ?? 0;
    const isExpressiveRun: boolean = match[0].length >= shortestExpressiveJamoRunLength;
    const isStuckToAWord: boolean =
      wordCharacterPattern.test(text.charAt(index - 1)) ||
      wordCharacterPattern.test(text.charAt(index + match[0].length));
    if (isExpressiveRun || !isStuckToAWord) {
      continue;
    }

    spans.push({
      index,
      text: match[0],
      excerpt: extractExcerpt(text, index, match[0].length),
    });
  }

  return spans;
}

const hangulSyllablePattern: RegExp = /[가-힣]/g;
const rareSyllablesOfColorAdjectivePasts: ReadonlySet<string> = new Set<string>(['얬', '렜']);

export function findRareHangulSyllableSpans(
  text: string,
  allowedText: string = '',
): BrokenHangulSpan[] {
  const allowed: Set<string> = new Set<string>(allowedText.match(hangulSyllablePattern) ?? []);
  const spans: BrokenHangulSpan[] = [];

  for (const match of text.matchAll(hangulSyllablePattern)) {
    const syllable: string = match[0];
    const isExpected: boolean =
      commonHangulSyllables.has(syllable) ||
      rareSyllablesOfColorAdjectivePasts.has(syllable) ||
      allowed.has(syllable);
    if (isExpected) {
      continue;
    }

    const index: number = match.index ?? 0;
    spans.push({ index, text: syllable, excerpt: extractExcerpt(text, index, syllable.length) });
  }

  return spans;
}

export function findBrokenGlyphSpans(text: string, allowedText: string = ''): BrokenHangulSpan[] {
  return [...findBrokenHangulSpans(text), ...findRareHangulSyllableSpans(text, allowedText)].sort(
    (left, right) => left.index - right.index,
  );
}
