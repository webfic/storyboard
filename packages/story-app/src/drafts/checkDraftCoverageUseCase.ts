import type { AiGateway } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { SceneCoverageIssue, UsageAttribution } from '@storyboard/story-contracts';
import { sceneBeatText, type SceneFile, type StoryUri } from '@storyboard/story-format';
import {
  failedResult,
  type ISceneRepository,
  type IUseCase,
  runUseCase,
  scenePath,
  type UseCaseFailure,
} from '@storyboard/story-model';

export interface CheckDraftCoverageRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly text: string;
}

export type CheckDraftCoverageResult =
  | {
      readonly ok: true;
      readonly beats: readonly string[];
      readonly issues: readonly SceneCoverageIssue[];
    }
  | UseCaseFailure;

export interface CheckDraftCoverageUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly scenes: ISceneRepository;
  readonly aiGateway: AiGateway;
}

export class CheckDraftCoverageUseCase
  implements IUseCase<CheckDraftCoverageRequest, CheckDraftCoverageResult>
{
  public constructor(private readonly dependencies: CheckDraftCoverageUseCaseDependencies) {}

  public async execute(request: CheckDraftCoverageRequest): Promise<CheckDraftCoverageResult> {
    return await runUseCase<CheckDraftCoverageResult>(
      this.dependencies.logger,
      'Draft coverage check failed',
      () => this.check(request),
    );
  }

  private async check(request: CheckDraftCoverageRequest): Promise<CheckDraftCoverageResult> {
    const { scenes, aiGateway } = this.dependencies;
    const scene: SceneFile = await scenes.readByUri(
      scenePath(request.workspaceRoot, request.sceneStem),
    );
    const beats: readonly string[] = (scene.card.beats ?? []).map(sceneBeatText);

    if (beats.length === 0) {
      return failedResult(`${request.sceneStem}: 씬 카드에 비트가 없어 확인할 것이 없습니다.`);
    }

    const attribution: UsageAttribution = { primary: { kind: 'scene', id: request.sceneStem } };
    const issues: readonly SceneCoverageIssue[] = await aiGateway
      .createService(request.workspaceRoot)
      .checkSceneCoverage(beats, request.text, {
        providerId: aiGateway.getTaskProvider('sceneCoverage'),
        attribution,
      });

    return { ok: true, beats, issues };
  }
}
