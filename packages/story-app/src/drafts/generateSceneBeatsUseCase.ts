import type { AiGateway } from '@storyboard/story-ai';
import type { SceneContextReader } from '#app/memory/sceneContextReader';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ConfigBridge } from '@storyboard/story-settings';
import type {
  ISceneRepository,
  StoryboardProjectPaths,
} from '@storyboard/story-model';
import {
  carryAuthorBeatValues,
  describeBeatTime,
  hasAuthorBeatValues,
  placeSceneStart,
  type AuthorValueCarry,
  type SceneContext,
  type SceneFile,
  type StoryUri,
  SceneParseError,
  type SceneBeat,
  type UnplacedAuthorValue,
} from '@storyboard/story-format';
import type { SceneFixedTimes, SceneQuestionDesk } from '#app/scenes/sceneQuestionDesk';
import {
  sceneContextPaths,
  getStoryboardProjectPaths,
} from '@storyboard/story-model';
import { hasSceneBeats, SceneBeatsResolver } from '#app/drafts/resolveSceneBeats';
import type { OffscreenFill, SceneOffscreenFiller } from '#app/drafts/sceneOffscreenFiller';

export interface GenerateSceneBeatsRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneUri: StoryUri;
  readonly fileName: string;
  readonly force?: boolean;
  readonly dryRun?: boolean;
  readonly gapsOnly?: boolean;
}

export type OffscreenSummary = Omit<OffscreenFill, 'beats'>;

export type GenerateSceneBeatsResult =
  | {
      readonly ok: true;
      readonly kind: 'proposed' | 'filled';
      readonly beats: readonly SceneBeat[];
      readonly written: boolean;
      readonly offscreen?: OffscreenSummary;
    }
  | { readonly ok: true; readonly kind: 'kept'; readonly beats: readonly SceneBeat[] }
  | { readonly ok: false; readonly kind: 'failed'; readonly message: string }
  | {
      readonly ok: false;
      readonly kind: 'unplaced';
      readonly message: string;
      readonly unplaced: readonly UnplacedAuthorValue[];
    };

export interface GenerateSceneBeatsUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly scenes: ISceneRepository;
  readonly sceneContext: SceneContextReader;
  readonly questions: Pick<SceneQuestionDesk, 'fixedTimes'>;
  readonly offscreen: Pick<SceneOffscreenFiller, 'fill'>;
}

type SceneReading = { readonly ok: true; readonly scene: SceneFile } | { readonly ok: false; readonly result: GenerateSceneBeatsResult };

type PlannedBeats = { readonly ok: true; readonly beats: SceneBeat[] } | { readonly ok: false; readonly result: GenerateSceneBeatsResult };

function summaryOf({ beats: _beats, ...summary }: OffscreenFill): { offscreen?: OffscreenSummary } {
  const isQuiet: boolean =
    summary.filled.length === 0 && summary.coveredByChronology === 0 && summary.open === 0 && summary.failure === undefined;
  return isQuiet ? {} : { offscreen: summary };
}

function authorTimeLines(beats: readonly SceneBeat[]): string[] {
  return beats.flatMap((beat): string[] =>
    typeof beat === 'string' || beat.time?.from !== 'author'
      ? []
      : [`작가가 정한 시각 ${describeBeatTime(beat.time)} — ${beat.text}`],
  );
}

function finishBeats(
  proposed: readonly SceneBeat[],
  previous: readonly SceneBeat[] | undefined,
  fixed: SceneFixedTimes,
): AuthorValueCarry {
  const started: SceneBeat[] = placeSceneStart(proposed, fixed.start);
  return previous === undefined ? { ok: true, beats: started } : carryAuthorBeatValues(previous, started);
}

export class GenerateSceneBeatsUseCase {
  private readonly beatsResolver: SceneBeatsResolver;

  public constructor(private readonly dependencies: GenerateSceneBeatsUseCaseDependencies) {
    this.beatsResolver = new SceneBeatsResolver(dependencies);
  }

  public async execute(request: GenerateSceneBeatsRequest): Promise<GenerateSceneBeatsResult> {
    const reading: SceneReading = await this.readScene(request.sceneUri);
    if (!reading.ok) {
      return reading.result;
    }

    const { scene } = reading;
    if (request.gapsOnly === true) {
      return await this.fillGaps(request, scene);
    }
    if (hasSceneBeats(scene) && request.force !== true) {
      return { ok: true, kind: 'kept', beats: scene.card.beats ?? [] };
    }

    const context: SceneContext = await this.contextOf(request.workspaceRoot, scene);
    const planned: PlannedBeats = await this.plan(request, scene, context);
    if (!planned.ok) {
      return planned.result;
    }

    const fill: OffscreenFill = await this.dependencies.offscreen.fill({
      workspaceRoot: request.workspaceRoot,
      stem: scene.stem,
      beats: planned.beats,
      characters: context.characters,
    });
    if (request.dryRun !== true) {
      await this.dependencies.scenes.writeBeatsByUri(request.sceneUri, fill.beats);
    }

    return { ok: true, kind: 'proposed', beats: fill.beats, written: request.dryRun !== true, ...summaryOf(fill) };
  }

  private async readScene(sceneUri: StoryUri): Promise<SceneReading> {
    try {
      return { ok: true, scene: await this.dependencies.scenes.readByUri(sceneUri) };
    } catch (error) {
      if (error instanceof SceneParseError) {
        return { ok: false, result: { ok: false, kind: 'failed', message: `씬 파일을 읽을 수 없습니다: ${error.message}` } };
      }
      throw error;
    }
  }

  private async contextOf(workspaceRoot: StoryUri, scene: SceneFile): Promise<SceneContext> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    return await this.dependencies.sceneContext.build(sceneContextPaths(paths), scene);
  }

  private async fillGaps(request: GenerateSceneBeatsRequest, scene: SceneFile): Promise<GenerateSceneBeatsResult> {
    if (!hasSceneBeats(scene)) {
      return { ok: true, kind: 'kept', beats: [] };
    }

    const context: SceneContext = await this.contextOf(request.workspaceRoot, scene);
    const fill: OffscreenFill = await this.dependencies.offscreen.fill({
      workspaceRoot: request.workspaceRoot,
      stem: scene.stem,
      beats: scene.card.beats ?? [],
      characters: context.characters,
    });
    const isWritten: boolean = fill.filled.length > 0 && request.dryRun !== true;
    if (isWritten) {
      await this.dependencies.scenes.writeBeatsByUri(request.sceneUri, fill.beats);
    }

    return { ok: true, kind: 'filled', beats: fill.beats, written: isWritten, ...summaryOf(fill) };
  }

  private async plan(request: GenerateSceneBeatsRequest, scene: SceneFile, context: SceneContext): Promise<PlannedBeats> {
    const { logger } = this.dependencies;
    const previous: readonly SceneBeat[] | undefined =
      hasSceneBeats(scene) && hasAuthorBeatValues(scene.card.beats ?? []) ? scene.card.beats : undefined;
    const fixed: SceneFixedTimes = await this.dependencies.questions.fixedTimes(request.workspaceRoot, scene.stem);

    let proposed: SceneBeat[];
    try {
      proposed = await this.beatsResolver.propose(request.workspaceRoot, scene, context.characters, [
        ...fixed.lines,
        ...authorTimeLines(previous ?? []),
      ]);
    } catch (error) {
      logger.error('Failed to propose scene beats', error);
      return { ok: false, result: { ok: false, kind: 'failed', message: `씬 비트를 전개하지 못했습니다: ${String(error)}` } };
    }

    if (proposed.length === 0) {
      return { ok: false, result: { ok: false, kind: 'failed', message: '씬 비트 전개 응답이 비어 있습니다.' } };
    }

    const finished: AuthorValueCarry = finishBeats(proposed, previous, fixed);
    return finished.ok
      ? { ok: true, beats: finished.beats }
      : {
          ok: false,
          result: {
            ok: false,
            kind: 'unplaced',
            message: '작가가 적은 시각이나 화면 밖 항목을 새 비트에 놓지 못해 아무것도 쓰지 않았습니다.',
            unplaced: finished.unplaced,
          },
        };
  }
}
