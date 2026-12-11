import type { NovelStageName } from '@storyboard/story-contracts';
import type { AssembleManuscriptResult } from '#app/manuscript/assembleManuscriptUseCase';
import type { INovelStage } from '#app/novel/novelStage';
import type { NovelPipelineResult } from '#app/novel/novelPipelineContract';
import type { NovelRun } from '#app/novel/novelRun';

export class AssembleStage implements INovelStage {
  public readonly id: NovelStageName = 'assemble';

  public async run(run: NovelRun): Promise<NovelPipelineResult | undefined> {
    await run.runStageOnce('assemble', '원고 조립 중…', () => this.assembleManuscript(run));
    return undefined;
  }

  public async assembleManuscript(run: NovelRun): Promise<void> {
    const assemblyResult: AssembleManuscriptResult =
      await run.services.collaborators.assembleManuscriptUseCase.execute({
        workspaceRoot: run.options.workspaceUri,
      });
    if (!assemblyResult.ok) {
      throw new Error(
        assemblyResult.kind === 'failed'
          ? assemblyResult.message
          : `원고를 조립할 수 없습니다: ${assemblyResult.kind}`,
      );
    }
  }
}
