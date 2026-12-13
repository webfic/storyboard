import { formatNumberedBeats } from '#ai/prompts/numberedBeats';
import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export const SceneCoveragePrompt: PromptModule<
  [beats: readonly string[], draft: string, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneCoverage'),
  build(
    beats: readonly string[],
    draft: string,
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('sceneCoverage', variant, {
      view: { numberedBeats: formatNumberedBeats(beats), draft },
    });
  },
};
