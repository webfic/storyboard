import type { ProjectFormat } from '@storyboard/story-format';
import { formatNumberedBeats } from '#ai/prompts/numberedBeats';
import { renderPrompt } from '#ai/prompts/promptResource';
import type { TemplateView } from '#ai/prompts/template';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface DraftRevisionInput {
  readonly body: string;
  readonly format: ProjectFormat;
  readonly instructions: readonly string[];
  readonly intent: string;
  readonly beats?: readonly string[];
  readonly facts: readonly string[];
  readonly characterCards?: readonly string[];
  readonly precedingText?: string;
  readonly followingText?: string;
}

export function draftRevisionView(input: DraftRevisionInput): TemplateView {
  const precedingText: string | undefined =
    input.precedingText !== undefined && input.precedingText.length > 0
      ? input.precedingText
      : undefined;
  const followingText: string | undefined =
    input.followingText !== undefined && input.followingText.length > 0
      ? input.followingText
      : undefined;

  return {
    hasSeams: precedingText !== undefined || followingText !== undefined,
    precedingText,
    followingText,
    instructions: input.instructions,
    intent: input.intent.trim().length > 0 ? input.intent : undefined,
    numberedBeats:
      input.beats !== undefined && input.beats.length > 0
        ? formatNumberedBeats(input.beats)
        : undefined,
    facts: input.facts.length > 0 ? input.facts.join('\n') : undefined,
    characterCards:
      input.characterCards && input.characterCards.length > 0
        ? input.characterCards.join('\n\n')
        : undefined,
    body: input.body,
  };
}

export const DraftRevisionPrompt: PromptModule<
  [input: DraftRevisionInput, variant?: PromptVariantId]
> = {
  config: promptTuning('draftRevision'),
  build(input: DraftRevisionInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('draftRevision', variant, { view: draftRevisionView(input) });
  },
};
