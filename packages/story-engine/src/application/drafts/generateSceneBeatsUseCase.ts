import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { ISceneRepository } from '#engine/application/drafts/draftRepositories';
import type { SceneContextReader } from '#engine/application/drafts/sceneContextReader';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ConfigBridge } from '@storyboard/story-settings';
import type {
  SceneContext,
  SceneFile,
  StoryboardProjectPaths,
  StoryUri,
} from '@storyboard/story-model';
import {
  SceneParseError,
  sceneContextPaths,
  getStoryboardProjectPaths,
  type SceneBeat,
} from '@storyboard/story-model';
import { hasSceneBeats, SceneBeatsResolver } from '#engine/application/drafts/resolveSceneBeats';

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
  | { readonly ok: false; readonly kind: 'failed'; readonly message: string };

export interface GenerateSceneBeatsUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly scenes: ISceneRepository;
  readonly sceneContext: SceneContextReader;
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

    let beats: SceneBeat[];
    try {
      beats = await this.beatsResolver.propose(request.workspaceRoot, scene, context.characters);
    } catch (error) {
      logger.error('Failed to propose scene beats', error);
      return {
        ok: false,
        kind: 'failed',
        message: `씬 비트를 전개하지 못했습니다: ${String(error)}`,
      };
    }

    if (beats.length === 0) {
      return { ok: false, kind: 'failed', message: '씬 비트 전개 응답이 비어 있습니다.' };
    }

    if (request.dryRun === true) {
      return { ok: true, kind: 'proposed', beats, written: false };
    }

    await scenes.writeBeatsByUri(request.sceneUri, beats);

    return { ok: true, kind: 'proposed', beats, written: true };
  }
}
