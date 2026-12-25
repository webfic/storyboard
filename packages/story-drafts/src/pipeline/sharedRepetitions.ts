import type { DraftCritiqueIssue, ParagraphRewrite } from '@storyboard/story-contracts';
import { splitDraftParagraphs } from '#drafts/pipeline/beatLocations';
import { applyParagraphRewrites, type NumberedParagraphs } from '#drafts/pipeline/paragraphRewrites';
import { locateQuoteSections } from '#drafts/pipeline/revisionSections';

export interface GatheredParagraph {
  readonly section: number;
  readonly paragraph: number;
  readonly text: string;
}

export interface SharedRepetitions {
  readonly issues: readonly DraftCritiqueIssue[];
  readonly paragraphs: readonly GatheredParagraph[];
  readonly blockingSections: readonly number[];
}

export interface SeparatedRepetitions {
  readonly shared: SharedRepetitions | undefined;
  readonly otherIssues: readonly DraftCritiqueIssue[];
}

const skippedTextMark: string = '(중략)';

function listSectionParagraphs(sections: readonly string[]): GatheredParagraph[] {
  return sections.flatMap((text, section) =>
    splitDraftParagraphs(text).map((span, index) => ({
      section,
      paragraph: index + 1,
      text: text.slice(span.start, span.end),
    })),
  );
}

function follows(paragraph: GatheredParagraph, previous: GatheredParagraph | undefined): boolean {
  return (
    previous !== undefined &&
    previous.section === paragraph.section &&
    previous.paragraph + 1 === paragraph.paragraph
  );
}

function gatherWithNeighbours(
  paragraphs: readonly GatheredParagraph[],
  located: ReadonlySet<number>,
): GatheredParagraph[] {
  return paragraphs.filter((paragraph, index) => {
    const previous: GatheredParagraph | undefined = paragraphs[index - 1];
    const next: GatheredParagraph | undefined = paragraphs[index + 1];
    const isBeforeLocated: boolean =
      next !== undefined && located.has(index + 1) && follows(next, paragraph);
    const isAfterLocated: boolean = located.has(index - 1) && follows(paragraph, previous);

    return located.has(index) || isBeforeLocated || isAfterLocated;
  });
}

export function separateSharedRepetitions(
  sections: readonly string[],
  critiqueIssues: readonly DraftCritiqueIssue[],
): SeparatedRepetitions {
  const paragraphs: readonly GatheredParagraph[] = listSectionParagraphs(sections);
  const texts: readonly string[] = paragraphs.map((paragraph) => paragraph.text);
  const issues: DraftCritiqueIssue[] = [];
  const otherIssues: DraftCritiqueIssue[] = [];
  const located: Set<number> = new Set<number>();
  const blockingSections: Set<number> = new Set<number>();

  for (const issue of critiqueIssues) {
    const places: readonly number[] =
      issue.category === 'repetition' ? locateQuoteSections(texts, issue.excerpt) : [];
    const placeSections: Set<number> = new Set(
      places.map((place) => paragraphs[place]?.section ?? 0),
    );
    const isShared: boolean = placeSections.size > 1;
    if (!isShared) {
      otherIssues.push(issue);
      continue;
    }

    issues.push(issue);
    places.forEach((place) => located.add(place));
    if (issue.severity === 'high') {
      placeSections.forEach((section) => blockingSections.add(section));
    }
  }

  const shared: SharedRepetitions | undefined =
    issues.length === 0
      ? undefined
      : {
          issues,
          paragraphs: gatherWithNeighbours(paragraphs, located),
          blockingSections: [...blockingSections],
        };
  return { shared, otherIssues };
}

export function numberGatheredParagraphs(
  paragraphs: readonly GatheredParagraph[],
): NumberedParagraphs {
  const numberedParagraphs: string = paragraphs
    .map((paragraph, index) => {
      const numbered: string = `[${index + 1}] ${paragraph.text}`;
      const isAfterGap: boolean = index > 0 && !follows(paragraph, paragraphs[index - 1]);
      return isAfterGap ? `${skippedTextMark}\n\n${numbered}` : numbered;
    })
    .join('\n\n');

  return { numberedParagraphs, paragraphCount: paragraphs.length };
}

export function applyGatheredRewrites(
  sections: readonly string[],
  paragraphs: readonly GatheredParagraph[],
  rewrites: readonly ParagraphRewrite[],
): ReadonlyMap<number, string> {
  const rewritesBySection: Map<number, ParagraphRewrite[]> = new Map<number, ParagraphRewrite[]>();

  for (const rewrite of rewrites) {
    const gathered: GatheredParagraph | undefined = paragraphs[rewrite.paragraph - 1];
    if (gathered === undefined) {
      continue;
    }

    const sectionRewrites: ParagraphRewrite[] = rewritesBySection.get(gathered.section) ?? [];
    sectionRewrites.push({ paragraph: gathered.paragraph, text: rewrite.text });
    rewritesBySection.set(gathered.section, sectionRewrites);
  }

  return new Map(
    [...rewritesBySection].map(([section, sectionRewrites]) => {
      const text: string = sections[section] ?? '';
      return [
        section,
        applyParagraphRewrites(text, splitDraftParagraphs(text), sectionRewrites),
      ] as const;
    }),
  );
}
