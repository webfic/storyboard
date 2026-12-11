import type { AiGateway } from '@storyboard/story-ai';
import type { GenerationTraceRecorder } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { StoryboardAiService } from '@storyboard/story-ai';
import type {
  DraftGenerationStepId,
  SceneCoverageIssue,
  TraceBeatStatus,
} from '@storyboard/story-contracts';
import {
  extractErrorMessage,
  type StoryUri,
} from '@storyboard/story-format';

export interface FinalBeatCoverageRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly beats: readonly string[];
  readonly body: string;
  readonly aiService: StoryboardAiService;
}

const finalDraftCoverageRule: string = 'final-draft';

function traceStatusOfBeat(issues: readonly SceneCoverageIssue[], beatNumber: number): TraceBeatStatus {
  const statuses: readonly string[] = issues
    .filter((issue) => issue.index === beatNumber)
    .map((issue) => issue.status);
  if (statuses.includes('missing')) {
    return 'missing';
  }

  return statuses.includes('reversed') ? 'reversed' : 'present';
}

export interface FinalBeatCoverageTracerDependencies {
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly traceRecorder: GenerationTraceRecorder;
}

export class FinalBeatCoverageTracer {
  public constructor(private readonly dependencies: FinalBeatCoverageTracerDependencies) {}

  public async trace(request: FinalBeatCoverageRequest): Promise<void> {
    const { workspaceRoot, sceneStem, beats, body, aiService } = request;
    const { aiGateway, traceRecorder } = this.dependencies;
    if (!traceRecorder.shouldCheckFinalBeats() || beats.length === 0) {
      return;
    }

    const checkStep: DraftGenerationStepId = 'checkFinalBeats';
    try {
      await traceRecorder.runStage(workspaceRoot, checkStep, async () => {
        const issues: readonly SceneCoverageIssue[] = await aiService.checkSceneCoverage(beats, body, {
          providerId: aiGateway.getTaskProvider('sceneCoverage'),
          attribution: { primary: { kind: 'scene', id: sceneStem } },
        });
        await traceRecorder.recordEvent(workspaceRoot, {
          kind: 'beats-checked',
          rule: finalDraftCoverageRule,
          beats: beats.map((text, index) => ({
            number: index + 1,
            text,
            status: traceStatusOfBeat(issues, index + 1),
          })),
        });
      });
    } catch (error) {
      this.dependencies.logger.warn(
        `${sceneStem}: 최종 원고의 비트 확인에 실패했습니다. 원고는 저장됐습니다. (${extractErrorMessage(error)})`,
      );
    }
  }
}
