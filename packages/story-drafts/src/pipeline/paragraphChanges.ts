import { splitDraftParagraphs, type ParagraphSpan } from '#drafts/pipeline/beatLocations';

export interface ParagraphChange {
  readonly before: string;
  readonly after: string;
  readonly afterStart: number;
  readonly afterEnd: number;
}

interface ParagraphPair {
  readonly before: number;
  readonly after: number;
}

function sliceParagraphs(text: string, spans: readonly ParagraphSpan[]): string {
  const first: ParagraphSpan | undefined = spans[0];
  const last: ParagraphSpan | undefined = spans.at(-1);
  return first === undefined || last === undefined ? '' : text.slice(first.start, last.end);
}

function countCommonParagraphs(before: readonly string[], after: readonly string[]): number[][] {
  const counts: number[][] = Array.from({ length: before.length + 1 }, () =>
    new Array<number>(after.length + 1).fill(0),
  );

  for (let left: number = before.length - 1; left >= 0; left -= 1) {
    for (let right: number = after.length - 1; right >= 0; right -= 1) {
      const row: number[] = counts[left] ?? [];
      const nextRow: number[] = counts[left + 1] ?? [];
      row[right] =
        before[left] === after[right]
          ? (nextRow[right + 1] ?? 0) + 1
          : Math.max(nextRow[right] ?? 0, row[right + 1] ?? 0);
    }
  }
  return counts;
}

function pairUnchangedParagraphs(
  before: readonly string[],
  after: readonly string[],
): ParagraphPair[] {
  const counts: number[][] = countCommonParagraphs(before, after);
  const pairs: ParagraphPair[] = [];
  let left: number = 0;
  let right: number = 0;

  while (left < before.length && right < after.length) {
    if (before[left] === after[right]) {
      pairs.push({ before: left, after: right });
      left += 1;
      right += 1;
    } else if ((counts[left + 1]?.[right] ?? 0) >= (counts[left]?.[right + 1] ?? 0)) {
      left += 1;
    } else {
      right += 1;
    }
  }
  return pairs;
}

export function listParagraphChanges(before: string, after: string): ParagraphChange[] {
  const beforeSpans: readonly ParagraphSpan[] = splitDraftParagraphs(before);
  const afterSpans: readonly ParagraphSpan[] = splitDraftParagraphs(after);
  const unchanged: ParagraphPair[] = pairUnchangedParagraphs(
    beforeSpans.map((span) => before.slice(span.start, span.end)),
    afterSpans.map((span) => after.slice(span.start, span.end)),
  );
  const changes: ParagraphChange[] = [];
  let nextBefore: number = 0;
  let nextAfter: number = 0;

  for (const pair of [...unchanged, { before: beforeSpans.length, after: afterSpans.length }]) {
    const removed: readonly ParagraphSpan[] = beforeSpans.slice(nextBefore, pair.before);
    const added: readonly ParagraphSpan[] = afterSpans.slice(nextAfter, pair.after);
    const firstAdded: ParagraphSpan | undefined = added[0];
    const lastAdded: ParagraphSpan | undefined = added.at(-1);

    if (removed.length > 0 && firstAdded !== undefined && lastAdded !== undefined) {
      changes.push({
        before: sliceParagraphs(before, removed),
        after: sliceParagraphs(after, added),
        afterStart: firstAdded.start,
        afterEnd: lastAdded.end,
      });
    }
    nextBefore = pair.before + 1;
    nextAfter = pair.after + 1;
  }
  return changes;
}
