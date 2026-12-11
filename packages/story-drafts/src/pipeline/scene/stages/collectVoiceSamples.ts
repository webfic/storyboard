import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import type { ResolvedSceneGenerationTuning } from '#drafts/pipeline/sceneGenerationTuning';
import type { RunSceneGenerationPipelineInput } from '#drafts/pipeline/sceneGenerationTypes';
import {
  type SceneDialogueRecord,
  selectRepresentativeDialogue,
  type VoiceSampleBounds,
} from '@storyboard/story-model';
import type {
  SceneStageId,
} from '@storyboard/story-contracts';
import type {
  CharacterCard,
} from '@storyboard/story-format';

export async function buildVoiceSamples(
  characters: readonly CharacterCard[],
  dialogueCorpus: RunSceneGenerationPipelineInput['dialogueCorpus'],
  sceneStem: string | undefined,
  tuning: ResolvedSceneGenerationTuning,
): Promise<Map<string, readonly string[]>> {
  const voiceSamples: Map<string, readonly string[]> = new Map<string, readonly string[]>();

  if (!dialogueCorpus) {
    return voiceSamples;
  }

  const corpus: readonly SceneDialogueRecord[] = await dialogueCorpus.loadCorpus();
  const seeds: Readonly<Record<string, readonly string[]>> =
    (await dialogueCorpus.loadVoiceSeeds?.())?.characters ?? {};
  const bounds: VoiceSampleBounds = {
    minimumLength: tuning.voiceSampleMinimumLength,
    maximumLength: tuning.voiceSampleMaximumLength,
  };

  for (const character of characters) {
    const fromDrafts: string[] = selectRepresentativeDialogue(
      corpus,
      character.id,
      sceneStem ?? '',
      tuning.voiceSampleLimit,
      bounds,
    );
    const fromNotes: string[] = (seeds[character.id] ?? []).filter(
      (line) =>
        line.length >= bounds.minimumLength &&
        line.length <= bounds.maximumLength &&
        !fromDrafts.includes(line),
    );
    const samples: string[] = [...fromDrafts, ...fromNotes].slice(0, tuning.voiceSampleLimit);
    if (samples.length > 0) {
      voiceSamples.set(character.name, samples);
    }
  }

  return voiceSamples;
}

export class CollectVoiceSamplesStage implements ISceneStage {
  public readonly id: SceneStageId = 'collectVoiceSamples';

  public async run(run: SceneGenerationRun): Promise<void> {
    run.voiceSamples = await buildVoiceSamples(
      run.context.characters,
      run.input.dialogueCorpus,
      run.input.sceneStem,
      run.tuning,
    );
  }
}
