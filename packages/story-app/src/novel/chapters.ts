import { draftPath, scenePath } from '@storyboard/story-model';
import { integerSettingDefault, type NovelStageName } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { GenerateDraftResult } from '@storyboard/story-drafts';
import type { ReviseDraftWorkflowResult } from '#app/drafts/reviseDraftUseCase';
import type { SummarizeChaptersResult } from '#app/memory/summarizeChaptersUseCase';
import type { ChapterGroup } from '@storyboard/story-planning';
import type { INovelStage } from '#app/novel/novelStage';
import type { NovelPipelineResult } from '#app/novel/novelPipelineContract';
import type { NovelRun } from '#app/novel/novelRun';

type ChapterDraftsOutcome =
  | 'finished'
  | 'paused'
  | 'cancelled'
  | { readonly limitReached: string };

export class ChaptersStage implements INovelStage {
  public readonly id: NovelStageName = 'chapters';

  public async run(run: NovelRun): Promise<NovelPipelineResult | undefined> {
    const chapterResult: NovelPipelineResult | undefined = await this.draftChapters(run);
    if (chapterResult) {
      return chapterResult;
    }

    return await run.checkpoint();
  }

  private async draftChapters(run: NovelRun): Promise<NovelPipelineResult | undefined> {
    const { state, completed } = run;
    if (completed.has('chapters')) {
      return undefined;
    }

    const groups: readonly ChapterGroup[] = await run.chapterGroups();

    for (
      let chapterIndex: number = state.nextChapterIndex;
      chapterIndex < groups.length;
      chapterIndex += 1
    ) {
      const group: ChapterGroup | undefined = groups[chapterIndex];
      if (!group) {
        continue;
      }

      const stopped: NovelPipelineResult | undefined = await this.draftChapter(
        run,
        group,
        chapterIndex,
        groups.length,
      );
      if (stopped) {
        return stopped;
      }
    }

    completed.add('chapters');
    await run.persist({});
    return undefined;
  }

  private async draftChapter(
    run: NovelRun,
    group: ChapterGroup,
    chapterIndex: number,
    chapterCount: number,
  ): Promise<NovelPipelineResult | undefined> {
    const { options } = run;
    options.onProgress(
      'chapters',
      `${chapterIndex + 1}/${chapterCount}장 «${group.title}» 초안·검수 중…`,
    );

    const draftsOutcome: ChapterDraftsOutcome = await this.draftAndRevise(run, group);
    if (draftsOutcome === 'cancelled') {
      return await run.cancel();
    }
    if (draftsOutcome === 'paused') {
      return await run.pause();
    }
    if (draftsOutcome !== 'finished') {
      return await run.pause(draftsOutcome.limitReached);
    }

    await this.refreshChapterSummary(run, chapterIndex);

    await run.persist({ nextChapterIndex: chapterIndex + 1 });

    if (options.shouldCancel()) {
      return await run.cancel();
    }

    return await this.pauseAfterChapter(run, chapterIndex, chapterCount);
  }

  private async pauseAfterChapter(
    run: NovelRun,
    chapterIndex: number,
    chapterCount: number,
  ): Promise<NovelPipelineResult | undefined> {
    const pausedAfterChapter: NovelPipelineResult | undefined = await run.pauseIfRequested();
    if (pausedAfterChapter) {
      return pausedAfterChapter;
    }

    const isLastChapter: boolean = chapterIndex === chapterCount - 1;
    if (run.options.runMode === 'chapter-approval' && !isLastChapter) {
      return await run.pauseForApproval({
        kind: 'chapter',
        info: `${chapterIndex + 1}장을 마쳤습니다. 다음 장으로 진행할까요?`,
        pausedMessage: `${chapterIndex + 1}장까지 진행하고 멈췄습니다.`,
      });
    }

    return undefined;
  }

  private async draftAndRevise(run: NovelRun, group: ChapterGroup): Promise<ChapterDraftsOutcome> {
    const { options, paths } = run;

    for (const stem of group.stems) {
      if (options.shouldCancel()) {
        return 'cancelled';
      }

      if (options.shouldPause?.()) {
        return 'paused';
      }

      const sceneUri: StoryUri = scenePath(options.workspaceUri, stem);
      const draftResult: GenerateDraftResult =
        await run.services.collaborators.generateDraftUseCase.execute({
          sceneUri,
          force: false,
          suppressLoggerPanel: true,
          shouldCancel: options.shouldCancel,
          reviseFollows: 'always',
          ...(options.allowUnconfirmed === true ? { allowUnconfirmed: true } : {}),
        });

      if (!draftResult.ok) {
        if (draftResult.kind === 'cancelled') {
          return 'cancelled';
        }
        if (draftResult.reason === 'usage-limit' || draftResult.reason === 'unconfirmed') {
          return { limitReached: draftResult.message };
        }
        throw new Error(`초안 생성 실패(${stem}): ${draftResult.message}`);
      }

      const reviseResult: ReviseDraftWorkflowResult =
        await run.services.collaborators.reviseDraftUseCase.execute({
          workspaceUri: options.workspaceUri,
          paths,
          draftUri: draftPath(options.workspaceUri, stem),
          sceneStem: stem,
          maxIterations: options.reviseMaxIterations,
          maxCompressionPercent:
            run.services.configBridge.getMaxCompressionPercent?.() ??
            integerSettingDefault('revise.length.maxCompressionPercent'),
          reviseScoreThreshold: 0,
          shouldCancel: options.shouldCancel,
          followsGeneration: true,
        });

      await run.services.revisionPlanRecorder.recordEntry(paths.workspaceRoot, {
        sceneStem: stem,
        checkedAt: new Date().toISOString(),
        revisionCount: reviseResult.revisionCount,
        remainingBlocking: reviseResult.remainingBlocking,
        instructions: reviseResult.instructions,
        preservedOriginal: reviseResult.preservedOriginal,
        rejection: reviseResult.rejection,
      });
    }

    return 'finished';
  }

  private async refreshChapterSummary(run: NovelRun, chapterIndex: number): Promise<void> {
    const summaryResult: SummarizeChaptersResult =
      await run.services.collaborators.summarizeChaptersUseCase.execute({
        workspaceRoot: run.options.workspaceUri,
        chapterIndex,
      });

    if (!summaryResult.ok) {
      run.options.onProgress(
        'chapters',
        `${chapterIndex + 1}장 요약을 갱신하지 못했습니다. 다음 장은 이전 요약으로 진행합니다.`,
      );
    }
  }
}
