import type { DraftInputRecord } from '@storyboard/story-memory';
import {
  draftPath,
  sceneCacheFilePath,
  type ISceneRepository,
  type SceneRoster,
  type StoryboardProjectPaths,
} from '@storyboard/story-model';
import type { ProjectFormat, SceneFile } from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';
import type { SceneInputHasher } from '#app/memory/sceneInputHasher';

export interface DraftRecordResealerDependencies {
  readonly fileSystem: IFileSystem;
  readonly scenes: ISceneRepository;
  readonly draftInputRecord: Pick<DraftInputRecord, 'rerecordCachedHash'>;
  readonly sceneInputHasher: SceneInputHasher;
}

export interface DraftRecordResealRequest {
  readonly paths: StoryboardProjectPaths;
  readonly format: ProjectFormat;
  readonly sceneBreakJoiner: string | undefined;
  readonly sceneOrders?: readonly number[];
}

export class DraftRecordResealer {
  public constructor(private readonly dependencies: DraftRecordResealerDependencies) {}

  public async reseal(request: DraftRecordResealRequest): Promise<readonly string[]> {
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(request.paths.workspaceRoot);
    const resealed: string[] = [];

    for (const scene of roster.scenes) {
      const isInRange: boolean = request.sceneOrders === undefined || request.sceneOrders.includes(scene.order);
      if (isInRange && (await this.resealScene(request, scene))) {
        resealed.push(scene.stem);
      }
    }
    return resealed;
  }

  private async resealScene(request: DraftRecordResealRequest, scene: SceneFile): Promise<boolean> {
    const { fileSystem, sceneInputHasher, draftInputRecord } = this.dependencies;
    if (!(await fileSystem.exists(draftPath(request.paths.workspaceRoot, scene.stem)))) {
      return false;
    }

    const currentHash: string | undefined = await sceneInputHasher.computeCurrent(request.paths, scene.stem, {
      format: request.format,
      sceneBreakJoiner: request.sceneBreakJoiner,
    });
    return (
      currentHash !== undefined &&
      (await draftInputRecord.rerecordCachedHash(sceneCacheFilePath(request.paths, scene), currentHash))
    );
  }
}
