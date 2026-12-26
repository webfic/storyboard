import {
  craftContractLines,
  proseConventionLines,
  narrativeStyleLines,
  type StyleDirective,
  type PromptVariantId,
} from '@storyboard/story-contracts';
import type { BeatAside } from '@storyboard/story-format';
import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface SceneSectionExpansionInput {
  readonly skeleton: string;
  readonly section: string;
  readonly previousSection?: string;
  readonly isPreviousSectionUnseen?: boolean;
  readonly upcomingOpening?: string;
  readonly finishedNextOpening?: string;
  readonly targetLength: number;
  readonly purpose?: string;
  readonly isLeanNarration?: boolean;
  readonly backgroundFacts?: readonly string[];
  readonly backgroundConflicts?: readonly string[];
  readonly castFacts?: readonly string[];
  readonly skeletonFacts?: readonly string[];
  readonly sceneCoordinates?: readonly string[];
  readonly asides?: readonly BeatAside[];
  readonly catchphraseLimits?: readonly string[];
  readonly sentenceFrameLimit?: string;
  readonly withheldAddressTerms?: readonly string[];
  readonly retryReasons?: readonly string[];
  readonly isUnderLengthRetry?: boolean;
  readonly style?: StyleDirective;
}

export const SceneSectionExpansionPrompt: PromptModule<
  [input: SceneSectionExpansionInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneSectionExpansion'),
  build(input: SceneSectionExpansionInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('sceneSectionExpansion', variant, {
      view: {
        targetLength: input.targetLength.toLocaleString(),
        purpose: input.purpose,
        isLeanNarration: input.isLeanNarration === true,
        hasRetryReasons: input.retryReasons !== undefined && input.retryReasons.length > 0,
        retryReasons: input.retryReasons?.join(' / '),
        isUnderLengthRetry: input.isUnderLengthRetry === true,
        hasBackgroundFacts: (input.backgroundFacts ?? []).length > 0,
        backgroundFacts: input.backgroundFacts ?? [],
        hasBackgroundConflicts: (input.backgroundConflicts ?? []).length > 0,
        backgroundConflicts: input.backgroundConflicts ?? [],
        hasCastFacts: (input.castFacts ?? []).length > 0,
        castFacts: input.castFacts ?? [],
        hasSkeletonFacts: (input.skeletonFacts ?? []).length > 0,
        skeletonFacts: input.skeletonFacts ?? [],
        hasSceneCoordinates: (input.sceneCoordinates ?? []).length > 0,
        sceneCoordinates: input.sceneCoordinates ?? [],
        hasPastBeats: input.asides?.includes('past') === true,
        hasMeanwhileBeats: input.asides?.includes('meanwhile') === true,
        hasCatchphraseLimits: (input.catchphraseLimits ?? []).length > 0,
        catchphraseLimits: input.catchphraseLimits ?? [],
        sentenceFrameLimit: input.sentenceFrameLimit,
        hasWithheldAddressTerms: (input.withheldAddressTerms ?? []).length > 0,
        withheldAddressTerms: input.withheldAddressTerms ?? [],
        skeleton: input.skeleton,
        previousSection: input.previousSection,
        isPreviousSectionUnseen: input.isPreviousSectionUnseen === true,
        upcomingOpening: input.upcomingOpening,
        finishedNextOpening: input.finishedNextOpening,
        section: input.section,
      },
      partials: {
        proseConventions: proseConventionLines(input.style?.narration?.tense).join('\n'),
        narrativeStyle: narrativeStyleLines(stripLength(input.style)).join('\n'),
        craftContract: craftContractLines(input.style?.craftContract).join('\n'),
      },
    });
  },
};

export function stripLength(style: StyleDirective | undefined): StyleDirective | undefined {
  if (!style || style.targetWordCount === undefined) {
    return style;
  }

  const { targetWordCount: _unused, ...rest } = style;
  return rest;
}
