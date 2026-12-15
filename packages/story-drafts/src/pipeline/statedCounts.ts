import type { ContinuityIssueLike } from '@storyboard/story-contracts';

export interface StatedCountMismatch {
  readonly claim: string;
  readonly quoted: string;
  readonly unit: StatedCountUnit;
  readonly stated: number;
  readonly actual: number;
}

type StatedCountUnit = 'characters' | 'occurrences';

interface QuoteSpan {
  readonly start: number;
  readonly end: number;
  readonly content: string;
}

const nativeOnes: Readonly<Record<string, number>> = {
  하나: 1,
  한: 1,
  둘: 2,
  두: 2,
  셋: 3,
  세: 3,
  석: 3,
  넷: 4,
  네: 4,
  넉: 4,
  다섯: 5,
  여섯: 6,
  일곱: 7,
  여덟: 8,
  아홉: 9,
};
const nativeTens: Readonly<Record<string, number>> = { 열: 10, 스물: 20, 스무: 20 };
const numeralSource: string =
  '(?:[0-9]{1,3}|(?:열|스물)?(?:하나|한|둘|두|셋|세|석|넷|네|넉|다섯|여섯|일곱|여덟|아홉)|열|스무)';
const numeralPartsPattern: RegExp =
  /^(열|스물|스무)?(하나|한|둘|두|셋|세|석|넷|네|넉|다섯|여섯|일곱|여덟|아홉)?$/;
const characterClaimSource: string = `(?<![가-힣0-9])(${numeralSource})\\s?(?:글자|음절|자)(?:네|다|야|요|예요|이다|이네|이야|였다|였네|이에요|입니다)?(?=[.!?…,~”"’']|$)`;
const leadingCharacterClaimPattern: RegExp = new RegExp(`^[.…·\\s]*${characterClaimSource}`);
const trailingCharacterClaimPattern: RegExp = new RegExp(
  `^\\s*(?:은|는|이|가|,|—)?\\s*${characterClaimSource}`,
);
const occurrenceClaimPattern: RegExp = new RegExp(
  `[‘'「]([^’'」\\n“”"]{1,15})[’'」][^.!?\\n“”"‘’]{0,30}?(?<![가-힣0-9])(${numeralSource})\\s?번(?!\\s?더|째|만|씩)`,
  'g',
);
const dialogueQuotePattern: RegExp = /[“"]([^“”"\n]*)[”"]/g;
const countedCharacterPattern: RegExp = /[가-힣A-Za-z0-9]/g;
const sceneBreakPattern: RegExp = /^\s*---\s*$/m;
const maxGapBetweenQuotes: number = 120;
const maxOccurrenceLookbehind: number = 600;
const minStatedOccurrences: number = 2;

function parseNumeral(numeral: string): number | undefined {
  if (/^[0-9]+$/.test(numeral)) {
    return Number(numeral);
  }
  const parts: RegExpExecArray | null = numeralPartsPattern.exec(numeral);
  if (!parts || (!parts[1] && !parts[2])) {
    return undefined;
  }
  const tens: number = parts[1] ? (nativeTens[parts[1]] ?? 0) : 0;
  const ones: number = parts[2] ? (nativeOnes[parts[2]] ?? 0) : 0;
  return tens + ones;
}

function countLetters(text: string): number {
  return (text.match(countedCharacterPattern) ?? []).length;
}

function listDialogueQuotes(body: string): QuoteSpan[] {
  return [...body.matchAll(dialogueQuotePattern)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    content: match[1] ?? '',
  }));
}

function isNearPreviousQuote(body: string, previous: QuoteSpan, current: QuoteSpan): boolean {
  const gap: string = body.slice(previous.end, current.start);
  return gap.length <= maxGapBetweenQuotes && !sceneBreakPattern.test(gap);
}

function toCharacterMismatch(
  claim: string,
  quoted: string,
  numeral: string,
): StatedCountMismatch[] {
  const stated: number | undefined = parseNumeral(numeral);
  const actual: number = countLetters(quoted);
  if (stated === undefined || actual === 0 || stated === actual) {
    return [];
  }
  return [{ claim, quoted, unit: 'characters', stated, actual }];
}

function findReplyCharacterClaims(body: string, quotes: readonly QuoteSpan[]): StatedCountMismatch[] {
  return quotes.flatMap((current, index): StatedCountMismatch[] => {
    const previous: QuoteSpan | undefined = quotes[index - 1];
    const claim: RegExpExecArray | null = leadingCharacterClaimPattern.exec(current.content);
    if (!previous || !claim || !isNearPreviousQuote(body, previous, current)) {
      return [];
    }
    return toCharacterMismatch(
      body.slice(previous.start, current.end),
      previous.content,
      claim[1] ?? '',
    );
  });
}

function findNarratedCharacterClaims(body: string, quotes: readonly QuoteSpan[]): StatedCountMismatch[] {
  return quotes.flatMap((quote): StatedCountMismatch[] => {
    const claim: RegExpExecArray | null = trailingCharacterClaimPattern.exec(body.slice(quote.end));
    if (!claim) {
      return [];
    }
    return toCharacterMismatch(
      body.slice(quote.start, quote.end + claim[0].length),
      quote.content,
      claim[1] ?? '',
    );
  });
}

function countWord(text: string, word: string): number {
  return text.split(word).length - 1;
}

function findOccurrenceMismatch(
  quotes: readonly QuoteSpan[],
  claim: RegExpExecArray,
): StatedCountMismatch[] {
  const word: string = (claim[1] ?? '').trim();
  const stated: number | undefined = parseNumeral(claim[2] ?? '');
  const windowStart: number = claim.index - maxOccurrenceLookbehind;
  const earlier: QuoteSpan[] = quotes.filter(
    (quote) => quote.end <= claim.index && quote.start >= windowStart,
  );
  const nearest: QuoteSpan | undefined = earlier[earlier.length - 1];
  if (stated === undefined || stated < minStatedOccurrences || !nearest || word.length === 0) {
    return [];
  }
  const actual: number = countWord(nearest.content, word);
  const total: number = earlier.reduce((sum, quote) => sum + countWord(quote.content, word), 0);
  if (actual === 0 || stated === actual || stated === total) {
    return [];
  }
  return [{ claim: claim[0], quoted: nearest.content, unit: 'occurrences', stated, actual }];
}

function findOccurrenceClaims(body: string, quotes: readonly QuoteSpan[]): StatedCountMismatch[] {
  return [...body.matchAll(occurrenceClaimPattern)].flatMap((claim) =>
    findOccurrenceMismatch(quotes, claim),
  );
}

export function findStatedCountMismatches(body: string): StatedCountMismatch[] {
  const quotes: QuoteSpan[] = listDialogueQuotes(body);
  return [
    ...findReplyCharacterClaims(body, quotes),
    ...findNarratedCharacterClaims(body, quotes),
    ...findOccurrenceClaims(body, quotes),
  ];
}

export function describeStatedCountMismatch(mismatch: StatedCountMismatch): string {
  const unitLabel: string = mismatch.unit === 'characters' ? '자' : '번';
  const counted: string =
    mismatch.unit === 'characters' ? '띄어쓰기·문장부호를 빼고 세면' : '그 대사에서 세면';
  return `본문이 "${mismatch.quoted}"를 ${mismatch.stated}${unitLabel}라고 셉니다. ${counted} ${mismatch.actual}${unitLabel}입니다`;
}

export function toStatedCountIssue(mismatch: StatedCountMismatch): ContinuityIssueLike {
  return {
    original: mismatch.claim,
    reason: `${describeStatedCountMismatch(mismatch)}. 셈하는 말을 실제 수에 맞춰 고쳐라.`,
    severity: 'high',
  };
}
