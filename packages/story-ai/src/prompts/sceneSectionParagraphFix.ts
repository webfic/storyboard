import {
  craftContractLines,
  narrativeStyleLines,
  proseConventionLines,
  type PromptVariantId,
} from '@storyboard/story-contracts';

import { renderPrompt, type RenderPromptOptions } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type SceneSectionExpansionInput, stripLength } from '#ai/prompts/sceneSectionExpansion';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';

export interface SceneSectionParagraphFixInput
  extends Pick<
    SceneSectionExpansionInput,
    | 'section'
    | 'backgroundFacts'
    | 'castFacts'
    | 'skeletonFacts'
    | 'sceneCoordinates'
    | 'catchphraseLimits'
    | 'sentenceFrameLimit'
    | 'withheldAddressTerms'
    | 'style'
  > {
  readonly numberedParagraphs: string;
  readonly paragraphCount: number;
  readonly reasons: readonly string[];
  readonly precedingText?: string;
  readonly followingText?: string;
}

export function describeNumberedSection(input: SceneSectionParagraphFixInput): RenderPromptOptions {
  const limits: readonly string[] = [
    ...(input.catchphraseLimits ?? []),
    ...(input.sentenceFrameLimit === undefined ? [] : [input.sentenceFrameLimit]),
  ];

  return {
    view: {
      section: input.section,
      numberedParagraphs: input.numberedParagraphs,
      reasons: input.reasons,
      hasBackgroundFacts: (input.backgroundFacts ?? []).length > 0,
      backgroundFacts: input.backgroundFacts ?? [],
      hasCastFacts: (input.castFacts ?? []).length > 0,
      castFacts: input.castFacts ?? [],
      hasSkeletonFacts: (input.skeletonFacts ?? []).length > 0,
      skeletonFacts: input.skeletonFacts ?? [],
      hasSceneCoordinates: (input.sceneCoordinates ?? []).length > 0,
      sceneCoordinates: input.sceneCoordinates ?? [],
      hasLimits: limits.length > 0,
      limits,
      hasWithheldAddressTerms: (input.withheldAddressTerms ?? []).length > 0,
      withheldAddressTerms: input.withheldAddressTerms ?? [],
      hasSeams: input.precedingText !== undefined || input.followingText !== undefined,
      precedingText: input.precedingText,
      followingText: input.followingText,
    },
    partials: {
      proseConventions: proseConventionLines(input.style?.narration?.tense).join('\n'),
      narrativeStyle: narrativeStyleLines(stripLength(input.style)).join('\n'),
      craftContract: craftContractLines(input.style?.craftContract).join('\n'),
    },
  };
}

export const SceneSectionParagraphFixPrompt: PromptModule<
  [input: SceneSectionParagraphFixInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneSectionParagraphFix'),
  build(input: SceneSectionParagraphFixInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('sceneSectionParagraphFix', variant, describeNumberedSection(input));
  },
};
