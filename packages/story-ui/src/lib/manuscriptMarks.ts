import type { DraftFinding } from '@storyboard/story-rpc';

export interface ManuscriptSegment {
  readonly text: string;
  readonly start: number;
  readonly finding?: DraftFinding;
}

export interface NamedSpan {
  readonly start: number;
  readonly end: number;
  readonly name: string;
}

export function splitByFindings(text: string, findings: readonly DraftFinding[]): ManuscriptSegment[] {
  const inRange: DraftFinding[] = findings
    .filter((finding: DraftFinding): boolean => finding.start < finding.end && finding.end <= text.length)
    .sort((left: DraftFinding, right: DraftFinding): number => left.start - right.start);
  const segments: ManuscriptSegment[] = [];
  let cursor: number = 0;

  for (const finding of inRange) {
    if (finding.start < cursor) {
      continue;
    }
    if (finding.start > cursor) {
      segments.push({ text: text.slice(cursor, finding.start), start: cursor });
    }
    segments.push({ text: text.slice(finding.start, finding.end), start: finding.start, finding });
    cursor = finding.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), start: cursor });
  }
  return segments;
}

export function findNamedSpans(text: string, names: readonly string[]): NamedSpan[] {
  const longestFirst: string[] = [...new Set(names)]
    .filter((name: string): boolean => name.trim().length > 0)
    .sort((left: string, right: string): number => right.length - left.length);
  const spans: NamedSpan[] = [];

  for (const name of longestFirst) {
    let from: number = text.indexOf(name);
    while (from !== -1) {
      const end: number = from + name.length;
      const overlapsLonger: boolean = spans.some((span: NamedSpan): boolean => from < span.end && end > span.start);
      if (!overlapsLonger) {
        spans.push({ start: from, end, name });
      }
      from = text.indexOf(name, end);
    }
  }
  return spans.sort((left: NamedSpan, right: NamedSpan): number => left.start - right.start);
}

export function findSpanAt(spans: readonly NamedSpan[], offset: number): NamedSpan | undefined {
  return spans.find((span: NamedSpan): boolean => offset >= span.start && offset < span.end);
}

export function completionPrefixOf(text: string, caret: number, maximumLength: number): string {
  return text.slice(Math.max(0, caret - maximumLength), caret);
}
