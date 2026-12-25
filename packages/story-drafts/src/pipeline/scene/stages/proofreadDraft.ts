import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import {
  assertNotCancelled,
  buildGenerateOptions,
  withAttribution,
} from '#drafts/pipeline/sceneGenerationStages';
import {
  applyProofreadEdits,
  splitIntoProofreadChunks,
  type ProofreadLimits,
  type ProofreadResult,
} from '#drafts/pipeline/proofreadEdits';
import type { GenerateTextOptions } from '@storyboard/story-ai';
import {
  AiProviderError,
  type ProofreadEdit,
  type SceneStageId,
} from '@storyboard/story-contracts';
import {
  characterMatchTokens,
  listBackgroundCardTexts,
  listCharacterCardTexts,
} from '@storyboard/story-format';
import { findBrokenGlyphSpans, type BrokenHangulSpan } from '#drafts/pipeline/brokenHangul';
import { runCallsTogether } from '#drafts/pipeline/parallelCalls';
import type { SceneWarning } from '@storyboard/story-model';

interface ProofreadChunk {
  readonly text: string;
  readonly warnings: readonly SceneWarning[];
}

export class ProofreadDraftStage implements ISceneStage {
  public readonly id: SceneStageId = 'proofreadDraft';

  public async run(run: SceneGenerationRun, stageWarnings: SceneWarning[]): Promise<void> {
    const allowedText: string = this.collectAllowedText(run);
    const chunks: string[] = splitIntoProofreadChunks(
      run.draftBody,
      run.tuning.proofreadChunkLength,
    );
    const options: GenerateTextOptions = withAttribution(
      buildGenerateOptions(run.providers, 'sceneProofread'),
      { primary: run.sceneRef },
    );

    const proofread: ProofreadChunk[] = await runCallsTogether(
      chunks,
      run.callLimits.stage,
      async (chunk, index) => {
        assertNotCancelled(run.shouldCancel);
        run.onProgress?.('proofreadDraft', index + 1, chunks.length);
        return await this.proofreadChunk(run, chunk, { allowedText, options });
      },
    );

    stageWarnings.push(...proofread.flatMap((chunk) => chunk.warnings));
    run.draftBody = proofread.map((chunk) => chunk.text).join('');
    stageWarnings.push(...this.describeRemainingGlyphs(run, allowedText));
  }

  private async proofreadChunk(
    run: SceneGenerationRun,
    chunk: string,
    context: { readonly allowedText: string; readonly options: GenerateTextOptions },
  ): Promise<ProofreadChunk> {
    const suspects: BrokenHangulSpan[] = findBrokenGlyphSpans(chunk, context.allowedText);
    let edits: ProofreadEdit[];

    try {
      edits = await run.aiService.proofreadSceneText(
        { text: chunk, suspects: suspects.map((span) => span.excerpt) },
        context.options,
      );
    } catch (error) {
      if (!(error instanceof AiProviderError)) {
        throw error;
      }

      return {
        text: chunk,
        warnings: [{ message: `교정: 한 조각을 교정하지 못했습니다 (${error.message})` }],
      };
    }

    const limits: ProofreadLimits = {
      maxEditLength: run.tuning.proofreadMaxEditLength,
      maxEditDistance: run.tuning.proofreadMaxEditDistance,
    };
    const { text }: ProofreadResult = applyProofreadEdits(chunk, edits, {
      allowedText: context.allowedText,
      authorText: this.collectAuthorText(run),
      limits,
    });
    return { text, warnings: [] };
  }

  private collectAuthorText(run: SceneGenerationRun): string {
    const { scene, characters, background } = run.context;

    return [
      scene.body,
      ...characters.flatMap(listCharacterCardTexts),
      ...(background === undefined ? [] : listBackgroundCardTexts(background)),
    ].join('\n');
  }

  private collectAllowedText(run: SceneGenerationRun): string {
    const cardNames: string[] = run.context.characters.flatMap((card) =>
      characterMatchTokens(card),
    );

    return [run.skeleton, run.background.name, ...cardNames].join('\n');
  }

  private describeRemainingGlyphs(run: SceneGenerationRun, allowedText: string): SceneWarning[] {
    const remaining: BrokenHangulSpan[] = findBrokenGlyphSpans(run.draftBody, allowedText);
    if (remaining.length === 0) {
      return [];
    }

    return [
      {
        message: `교정 뒤에도 깨진 글자 ${remaining.length}곳이 남았습니다: ${remaining.map((span) => `"${span.excerpt}"`).join(', ')}`,
        kinds: ['broken-hangul'],
      },
    ];
  }
}
