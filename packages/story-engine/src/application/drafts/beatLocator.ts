import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { BeatLocationSource } from '#engine/application/drafts/draftGenerationContract';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type {
  GenerationTraceRecorder,
  TraceRunSession,
} from '#engine/persistence/generationTraceRecorder';
import {
  numberParagraphsForPrompt,
  placeBeatsByParagraph,
  splitDraftParagraphs,
  type ParagraphSpan,
} from '#engine/pipeline/beatLocations';
import type { StoryboardAiService } from '@storyboard/story-ai';
import {
  draftGenerationTraceKind,
  extractErrorMessage,
  type BeatLocation,
  type DraftGenerationStepId,
} from '@storyboard/story-model';

export interface BeatLocatorDependencies {
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly traceRecorder: GenerationTraceRecorder;
}

export class BeatLocator {
  public constructor(private readonly dependencies: BeatLocatorDependencies) {}

  public async locate(source: BeatLocationSource, body: string): Promise<readonly BeatLocation[] | undefined> {
    const paragraphs: readonly ParagraphSpan[] = splitDraftParagraphs(body);
    if (paragraphs.length === 0) {
      return source.beats.map((_, index): BeatLocation => ({ beat: index + 1, isLocated: false }));
    }

    const { traceRecorder } = this.dependencies;
    const session: TraceRunSession = await traceRecorder.startRun(source.workspaceRoot, {
      kind: draftGenerationTraceKind,
      subject: { sceneStem: source.sceneStem },
      continuesRunOfKind: draftGenerationTraceKind,
    });
    const locateStep: DraftGenerationStepId = 'locateBeats';
    try {
      const locations: readonly BeatLocation[] = await traceRecorder.runStage(
        source.workspaceRoot,
        locateStep,
        () => this.askForStartParagraphs(source, body, paragraphs),
      );
      await session.finish('completed');
      return locations;
    } catch (error) {
      await session.finish('completed');
      this.dependencies.logger.warn(
        `${source.sceneStem}: 비트 위치를 찾지 못했습니다. 원고는 저장됐습니다. (${extractErrorMessage(error)})`,
      );
      return undefined;
    }
  }

  private async askForStartParagraphs(
    source: BeatLocationSource,
    body: string,
    paragraphs: readonly ParagraphSpan[],
  ): Promise<readonly BeatLocation[]> {
    const { aiGateway } = this.dependencies;
    const aiService: StoryboardAiService = aiGateway.createService(source.workspaceRoot);
    const paragraphByBeat: ReadonlyMap<number, number> = await aiService.locateBeatParagraphs(
      source.beats,
      numberParagraphsForPrompt(body, paragraphs),
      paragraphs.length,
      {
        providerId: aiGateway.getTaskProvider('beatLocation'),
        attribution: { primary: { kind: 'scene', id: source.sceneStem } },
      },
    );

    return placeBeatsByParagraph(source.beats.length, paragraphs, paragraphByBeat);
  }
}
