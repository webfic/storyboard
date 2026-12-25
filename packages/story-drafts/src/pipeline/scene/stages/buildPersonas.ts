import { runCallsTogether } from '#drafts/pipeline/parallelCalls';
import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import {
  assertNotCancelled,
  buildGenerateOptions,
  withAttribution,
} from '#drafts/pipeline/sceneGenerationStages';
import type { GenerateTextOptions } from '@storyboard/story-ai';
import type { SceneStageId } from '@storyboard/story-contracts';
import type { CharacterCard } from '@storyboard/story-format';

export class BuildPersonasStage implements ISceneStage {
  public readonly id: SceneStageId = 'buildPersonas';

  public async run(run: SceneGenerationRun): Promise<void> {
    const personaOptions: GenerateTextOptions = {
      ...buildGenerateOptions(run.providers, 'personaGeneration'),
      styleDirective: run.styleDirective,
    };
    const characters: readonly CharacterCard[] = run.context.characters;
    let finishedCount: number = 0;

    const personasInCastOrder: (readonly [string, string])[] = await runCallsTogether(
      characters,
      run.callLimits.stage,
      async (character): Promise<readonly [string, string]> => {
        const persona: string = await this.loadOrCreatePersona(run, character, personaOptions);
        finishedCount += 1;
        run.onProgress?.('buildPersonas', finishedCount, characters.length);
        assertNotCancelled(run.shouldCancel);
        return [character.name, persona];
      },
    );

    run.personasUsed = new Map<string, string>(personasInCastOrder);
  }

  private async loadOrCreatePersona(
    run: SceneGenerationRun,
    character: CharacterCard,
    options: GenerateTextOptions,
  ): Promise<string> {
    const cached: string | undefined = await run.input.personaStore?.load(character);
    if (cached !== undefined) {
      return cached;
    }

    const persona: string = await run.aiService.createCharacterPersona(
      character,
      withAttribution(options, {
        primary: { kind: 'character', id: character.id },
        participants: [run.sceneRef],
      }),
    );
    await run.input.personaStore?.save(character, persona);
    return persona;
  }
}
