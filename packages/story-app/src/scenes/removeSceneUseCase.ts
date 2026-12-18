import {
  type CardRoster,
  draftPath,
  type IChronologyRepository,
  type ICardRepository,
  type ISceneRepository,
  type SceneRosterEntry,
} from '@storyboard/story-model';
import { removeSceneFromChronology, type ChronologyRemoval } from '@storyboard/story-chronology';
import {
  draftRevisionRelativeDirectory,
  joinStoryPath,
  retargetRemovedSceneWindows,
  sceneCacheRelativeDirectory,
  type StoryChronology,
  type RemovedSceneNeighbours,
  type Statement,
  type StoryUri,
} from '@storyboard/story-format';

import { runUseCase, type IUseCase, type UseCaseFailure } from '@storyboard/story-model';
import type { ISceneRenumberer, SceneStemChange } from '@storyboard/story-scenes';
import type { IFileSystem } from '@storyboard/story-host';
import type { IStoryboardLogger } from '@storyboard/story-host';

export interface RemoveSceneRequest {
  readonly workspaceRoot: StoryUri;
  readonly scene: string;
}

export type RemoveSceneResult =
  | {
      readonly ok: true;
      readonly kind: 'removed';
      readonly stem: string;
      readonly renamed: readonly SceneStemChange[];
      readonly chronologyEvents: readonly string[];
    }
  | { readonly ok: false; readonly kind: 'missing'; readonly message: string }
  | UseCaseFailure;

export interface RemoveSceneUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly cards: ICardRepository;
  readonly chronology: IChronologyRepository;
  readonly scenes: ISceneRepository;
  readonly sceneRenumberer: ISceneRenumberer;
}

export class RemoveSceneUseCase implements IUseCase<RemoveSceneRequest, RemoveSceneResult> {
  public constructor(private readonly dependencies: RemoveSceneUseCaseDependencies) {}

  public async execute(request: RemoveSceneRequest): Promise<RemoveSceneResult> {
    return await runUseCase<RemoveSceneResult>(
      this.dependencies.logger,
      'Remove scene failed',
      () => this.remove(request),
    );
  }

  private async remove(request: RemoveSceneRequest): Promise<RemoveSceneResult> {
    const root: StoryUri = request.workspaceRoot;
    const renumberer: ISceneRenumberer = this.dependencies.sceneRenumberer;
    await renumberer.resume(root);

    const removing: SceneRosterEntry | undefined = await this.dependencies.scenes.find(
      root,
      request.scene,
    );
    if (removing === undefined) {
      return { ok: false, kind: 'missing', message: `씬이 없습니다: ${request.scene}` };
    }

    const removedSceneId: string = removing.content.header.id;
    const neighbours: RemovedSceneNeighbours = await this.findNeighbours(root, removedSceneId);
    await renumberer.withdraw(root, removedSceneId);
    await this.deleteSceneFiles(root, removing);
    await this.retargetCardSceneWindows(root, removedSceneId, neighbours);
    const chronologyEvents: readonly string[] = await this.retargetChronology(root, removedSceneId, neighbours);

    return {
      ok: true,
      kind: 'removed',
      stem: removing.file.stem,
      renamed: await renumberer.renumber(root),
      chronologyEvents,
    };
  }

  private async findNeighbours(root: StoryUri, sceneId: string): Promise<RemovedSceneNeighbours> {
    const { entries } = await this.dependencies.scenes.loadRoster(root);
    const index: number = entries.findIndex((entry) => entry.content.header.id === sceneId);
    const previous: string | undefined = entries[index - 1]?.content.header.id;
    const next: string | undefined = entries[index + 1]?.content.header.id;

    return {
      ...(previous === undefined ? {} : { previous }),
      ...(next === undefined ? {} : { next }),
    };
  }

  private async retargetCardSceneWindows(
    root: StoryUri,
    removedSceneId: string,
    neighbours: RemovedSceneNeighbours,
  ): Promise<void> {
    const { cards } = this.dependencies;
    const roster: CardRoster = await cards.loadRoster(root);

    for (const bundle of roster.bundles) {
      const statements: readonly Statement[] | undefined = retargetRemovedSceneWindows(
        bundle.statements,
        removedSceneId,
        neighbours,
      );
      if (statements !== undefined) {
        await cards.rewriteBundle(root, bundle, { header: bundle.header, statements });
      }
    }
  }

  private async retargetChronology(
    root: StoryUri,
    removedSceneId: string,
    neighbours: RemovedSceneNeighbours,
  ): Promise<readonly string[]> {
    const stored: StoryChronology | undefined = await this.dependencies.chronology.read(root);
    const removal: ChronologyRemoval | undefined =
      stored === undefined ? undefined : removeSceneFromChronology(stored, removedSceneId, neighbours);
    if (removal === undefined) {
      return [];
    }

    await this.dependencies.chronology.write(root, removal.chronology);
    return removal.events;
  }

  private async deleteSceneFiles(root: StoryUri, removing: SceneRosterEntry): Promise<void> {
    const { fileSystem, scenes } = this.dependencies;
    const sceneId: string = removing.content.header.id;

    await scenes.removeBundle(root, removing.path);
    for (const uri of [
      draftPath(root, removing.file.stem),
      joinStoryPath(root, ...draftRevisionRelativeDirectory(sceneId).split('/')),
      joinStoryPath(root, ...sceneCacheRelativeDirectory(sceneId).split('/')),
    ]) {
      if (await fileSystem.exists(uri)) {
        await fileSystem.delete(uri);
      }
    }
  }
}
