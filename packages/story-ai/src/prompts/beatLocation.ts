import { formatNumberedBeats } from '#ai/prompts/numberedBeats';
import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export const BeatLocationPrompt: PromptModule<
  [beats: readonly string[], numberedParagraphs: string, variant?: PromptVariantId]
> = {
  config: promptTuning('beatLocation'),
  build(
    beats: readonly string[],
    numberedParagraphs: string,
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('beatLocation', variant, {
      view: { numberedBeats: formatNumberedBeats(beats), numberedParagraphs },
    });
  },
};
