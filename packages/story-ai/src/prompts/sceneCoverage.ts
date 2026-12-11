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
      view: { numberedBeats: numberedBeats(beats), draft },
    });
  },
};

function numberedBeats(beats: readonly string[]): string {
  return beats.map((beat, index) => `${index + 1}. ${beat}`).join('\n');
}
