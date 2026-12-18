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

export interface GenerateSceneBeatsRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneUri: StoryUri;
  readonly fileName: string;
  readonly force?: boolean;
  readonly dryRun?: boolean;
}

export type GenerateSceneBeatsResult =
  | {
      readonly ok: true;
      readonly kind: 'proposed';
      readonly beats: readonly SceneBeat[];
      readonly written: boolean;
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
    const { logger, scenes, sceneContext } = this.dependencies;
    let scene: SceneFile;
    try {
      scene = await scenes.readByUri(request.sceneUri);
    } catch (error) {
      if (error instanceof SceneParseError) {
        return {
          ok: false,
          kind: 'failed',
          message: `씬 파일을 읽을 수 없습니다: ${error.message}`,
        };
      }
      throw error;
    }

    if (hasSceneBeats(scene) && request.force !== true) {
      return { ok: true, kind: 'kept', beats: scene.card.beats ?? [] };
    }

    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(request.workspaceRoot);
    const context: SceneContext = await sceneContext.build(sceneContextPaths(paths), scene);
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
      return {
        ok: false,
        kind: 'failed',
        message: `씬 비트를 전개하지 못했습니다: ${String(error)}`,
      };
    }

    if (proposed.length === 0) {
      return { ok: false, kind: 'failed', message: '씬 비트 전개 응답이 비어 있습니다.' };
    }

    const finished: AuthorValueCarry = finishBeats(proposed, previous, fixed);
    if (!finished.ok) {
      return {
        ok: false,
        kind: 'unplaced',
        message: '작가가 적은 시각이나 화면 밖 항목을 새 비트에 놓지 못해 아무것도 쓰지 않았습니다.',
        unplaced: finished.unplaced,
      };
    }

    const beats: SceneBeat[] = finished.beats;
    if (request.dryRun === true) {
      return { ok: true, kind: 'proposed', beats, written: false };
    }

    await scenes.writeBeatsByUri(request.sceneUri, beats);

    return { ok: true, kind: 'proposed', beats, written: true };
  }
}
