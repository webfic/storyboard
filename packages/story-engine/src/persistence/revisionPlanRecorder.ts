import {
  createEmptyRevisionPlan,
  upsertRevisionEntry,
  type RevisionPlan,
  type RevisionPlanEntry,
  type SceneRename,
  type StoryboardProjectPaths,
  type StoryUri,
} from '@storyboard/story-model';

import type { IFileSystem } from '@storyboard/story-host';
import type { ISceneRenameFollower } from '@storyboard/story-scenes';
import type { ReviseRound } from '#engine/pipeline/reviseLoop';
import {
  RevisionPlanStore,
  type StoredRevisionPlan,
} from '#engine/persistence/cache/revisionPlanStore';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import {
  sceneCacheDirectoryPath,
  sceneReviseRoundsPath,
  type SceneCacheKey,
} from '#engine/persistence/sceneCacheWorkspace';

export interface RevisionPlanRecorderDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
}

export class RevisionPlanRecorder implements ISceneRenameFollower {
  public constructor(private readonly dependencies: RevisionPlanRecorderDependencies) {}

  public async recordEntry(workspaceRoot: StoryUri, entry: RevisionPlanEntry): Promise<void> {
    const store: RevisionPlanStore = await this.openStore(workspaceRoot);
    const current: RevisionPlan = store.findLatest()?.plan ?? createEmptyRevisionPlan();

    store.saveLatest(upsertRevisionEntry(current, entry));
  }

  public async readLatest(workspaceRoot: StoryUri): Promise<StoredRevisionPlan | undefined> {
    return (await this.openStore(workspaceRoot)).findLatest();
  }

  public async replaceLatest(workspaceRoot: StoryUri, plan: RevisionPlan): Promise<void> {
    (await this.openStore(workspaceRoot)).saveLatest(plan);
  }

  public async followSceneRename(workspaceRoot: StoryUri, rename: SceneRename): Promise<void> {
    const plan: RevisionPlan | undefined = (await this.readLatest(workspaceRoot))?.plan;
    const isMentioned: boolean =
      plan?.entries.some((entry) => entry.sceneStem === rename.from.stem) ?? false;
    if (plan === undefined || !isMentioned) {
      return;
    }

    const entries: RevisionPlanEntry[] = plan.entries
      .map((entry) =>
        entry.sceneStem === rename.from.stem ? { ...entry, sceneStem: rename.to.stem } : entry,
      )
      .sort((left, right) => left.sceneStem.localeCompare(right.sceneStem));
    await this.replaceLatest(workspaceRoot, { ...plan, entries });
  }

  public async recordRounds(
    paths: StoryboardProjectPaths,
    scene: SceneCacheKey,
    rounds: readonly ReviseRound[],
  ): Promise<void> {
    const sceneStem: string = scene.stem;
    await this.dependencies.fileSystem.createDirectory(sceneCacheDirectoryPath(paths, scene));
    await this.dependencies.fileSystem.writeFile(
      sceneReviseRoundsPath(paths, scene),
      new TextEncoder().encode(
        `${JSON.stringify({ sceneStem, checkedAt: new Date().toISOString(), rounds }, null, 2)}\n`,
      ),
    );
  }

  private async openStore(workspaceRoot: StoryUri): Promise<RevisionPlanStore> {
    return new RevisionPlanStore(await this.dependencies.caches.open(workspaceRoot));
  }
}
