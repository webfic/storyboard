import type { ContinuityIssueLike } from '@storyboard/story-contracts';
import { listParagraphChanges, type ParagraphChange } from '#drafts/pipeline/paragraphChanges';
import {
  joinDraftSections,
  longestFragment,
  type DraftSections,
} from '#drafts/pipeline/revisionSections';
import { normalizeForMatch } from '#drafts/pipeline/textMatch';

export interface SectionRewrite {
  readonly before: readonly string[];
  readonly after: DraftSections;
  readonly blockingSections: ReadonlySet<number>;
}

export interface RestoredParagraphs extends ParagraphChange {
  readonly section: number;
}

export interface ContradictionRestoration {
  readonly body: string;
  readonly restored: readonly RestoredParagraphs[];
  readonly remainingIssues: readonly ContinuityIssueLike[];
}

const shortestTraceableQuoteLength: number = 6;
const quotedPassagePattern: RegExp = /«([^«»]+)»/g;

function listChangesFreeToRestore(rewrite: SectionRewrite): RestoredParagraphs[] {
  return rewrite.after.sections.flatMap((after, section) =>
    rewrite.blockingSections.has(section)
      ? []
      : listParagraphChanges(rewrite.before[section] ?? '', after).map((change) => ({
          ...change,
          section,
        })),
  );
}

function listTraceableQuotes(issue: ContinuityIssueLike): string[] {
  const passages: string[] = [...issue.reason.matchAll(quotedPassagePattern)].map(
    (match) => match[1] ?? '',
  );
  return [issue.original, ...passages]
    .map((quote) => normalizeForMatch(longestFragment(quote)))
    .filter((quote) => quote.length >= shortestTraceableQuoteLength);
}

function findChangeThatWrote(
  issue: ContinuityIssueLike,
  changes: readonly RestoredParagraphs[],
  draft: string,
): RestoredParagraphs | undefined {
  const quotesInOnePlace: string[] = listTraceableQuotes(issue).filter(
    (quote) => draft.split(quote).length === 2,
  );

  for (const quote of quotesInOnePlace) {
    const change: RestoredParagraphs | undefined = changes.find(
      ({ before, after }) =>
        normalizeForMatch(after).includes(quote) && !normalizeForMatch(before).includes(quote),
    );
    if (change !== undefined) {
      return change;
    }
  }
  return undefined;
}

function putBack(sections: readonly string[], restored: readonly RestoredParagraphs[]): string[] {
  return sections.map((text, section) =>
    restored
      .filter((change) => change.section === section)
      .sort((left, right) => right.afterStart - left.afterStart)
      .reduce(
        (current, change) =>
          current.slice(0, change.afterStart) + change.before + current.slice(change.afterEnd),
        text,
      ),
  );
}

export function restoreNewContradictions(
  rewrite: SectionRewrite,
  issues: readonly ContinuityIssueLike[],
): ContradictionRestoration {
  const changes: readonly RestoredParagraphs[] = listChangesFreeToRestore(rewrite);
  const draft: string = normalizeForMatch(joinDraftSections(rewrite.after));
  const restored: Set<RestoredParagraphs> = new Set<RestoredParagraphs>();

  const remainingIssues: ContinuityIssueLike[] = issues.filter((issue) => {
    const change: RestoredParagraphs | undefined =
      issue.severity === 'high' ? findChangeThatWrote(issue, changes, draft) : undefined;
    if (change !== undefined) {
      restored.add(change);
    }
    return change === undefined;
  });

  return {
    body: joinDraftSections({
      sections: putBack(rewrite.after.sections, [...restored]),
      separators: rewrite.after.separators,
    }),
    restored: [...restored],
    remainingIssues,
  };
}
