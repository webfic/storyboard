import type {
  StoryboardProjectPaths,
  StoryUri,
  StoryWorkspaceFolder,
} from '@storyboard/story-model';
import {
  draftPath,
  extractErrorMessage,
  getStoryboardProjectPaths,
  parseSceneFileName,
} from '@storyboard/story-model';
import type { ConfigBridge } from '@storyboard/story-ai';
import type { RevisionPlanRecorder } from '#engine/persistence/revisionPlanRecorder';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { IStoryboardLogger } from '#engine/ports/logger';
import type { IWorkspaceLocator } from '#engine/ports/workspaceLocator';
import type { ReviseDraftUseCase, ReviseDraftWorkflowResult } from '#engine/application/drafts/reviseDraftUseCase';

export type ReviseGateHooks = {
  readonly onProgress?: (message: string) => void;
  readonly shouldCancel?: () => boolean;
};

export type ReviseAfterGenerateHooks = ReviseGateHooks & {
  readonly onWillRun?: () => void;
};

export interface ReviseAfterGenerateGateDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly configBridge: ConfigBridge;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly reviseDraftUseCase: ReviseDraftUseCase;
}

export class ReviseAfterGenerateGate {
  public constructor(private readonly dependencies: ReviseAfterGenerateGateDependencies) {}

  public async maybeRunAfterGenerate(
    sceneUri: StoryUri,
    hooks: ReviseAfterGenerateHooks = {},
  ): Promise<ReviseDraftWorkflowResult | undefined> {
    const { configBridge, workspaceLocator } = this.dependencies;
    if (!configBridge.isReviseAfterGenerateEnabled() || hooks.shouldCancel?.()) {
      return undefined;
    }

    const folder: StoryWorkspaceFolder | undefined = workspaceLocator.folderFor(sceneUri);
    const sceneStem: string | undefined = parseSceneFileName(
      sceneUri.path.split('/').at(-1) ?? '',
    )?.stem;

    if (!folder || !sceneStem) {
      return undefined;
    }

    hooks.onWillRun?.();
    return await this.runForScene(folder.uri, sceneStem, hooks, { followsGeneration: true });
  }

  public async runForScene(
    workspaceUri: StoryUri,
    sceneStem: string,
    hooks: ReviseGateHooks = {},
    options: { readonly followsGeneration: boolean } = { followsGeneration: false },
  ): Promise<ReviseDraftWorkflowResult | undefined> {
    const { logger, fileSystem, configBridge, revisionPlanRecorder, reviseDraftUseCase } =
      this.dependencies;
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceUri);
    const draftUri: StoryUri = draftPath(workspaceUri, sceneStem);

    if (!(await fileSystem.exists(draftUri))) {
      return undefined;
    }

    const reviseResult: ReviseDraftWorkflowResult = await reviseDraftUseCase.execute({
      workspaceUri,
      paths,
      draftUri,
      sceneStem,
      maxIterations: configBridge.getReviseMaxIterations(),
      maxCompressionPercent: configBridge.getMaxCompressionPercent(),
      reviseScoreThreshold: configBridge.getReviseScoreThreshold(),
      onProgress: hooks.onProgress,
      shouldCancel: hooks.shouldCancel,
      followsGeneration: options.followsGeneration,
    });

    try {
      await revisionPlanRecorder.recordEntry(paths.workspaceRoot, {
        sceneStem,
        checkedAt: new Date().toISOString(),
        revisionCount: reviseResult.revisionCount,
        remainingBlocking: reviseResult.remainingBlocking,
        instructions: reviseResult.instructions,
        preservedOriginal: reviseResult.preservedOriginal,
        rejection: reviseResult.rejection,
      });
    } catch (error) {
      logger.warn(
        `수정 계획 기록에 실패했습니다: ${extractErrorMessage(error)}`,
      );
    }

    return reviseResult;
  }
}
