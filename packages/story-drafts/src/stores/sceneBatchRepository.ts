import { hasStoryboardProjectAt, type ISceneRepository } from '@storyboard/story-model';
import type { StoryUri } from '@storyboard/story-format';
import type { IWorkspaceLocator } from '@storyboard/story-host';
import type { IFileSystem } from '@storyboard/story-host';
import type { BatchSceneList, ISceneBatchRepository } from '#drafts/ports/draftRepositories';

export class SceneBatchRepository implements ISceneBatchRepository {
  public constructor(
    private readonly fileSystem: IFileSystem,
    private readonly workspaceLocator: IWorkspaceLocator,
    private readonly scenes: ISceneRepository,
  ) {}

  public async listStoryboardScenes(): Promise<BatchSceneList> {
    const scenes: StoryUri[] = [];
    let projectCount: number = 0;
    for (const folder of this.workspaceLocator.folders()) {
      if (!(await hasStoryboardProjectAt(folder.uri, (uri) => this.fileSystem.exists(uri))))
        continue;
      projectCount += 1;
      scenes.push(
        ...(await this.scenes.loadRoster(folder.uri)).scenes.map((scene) =>
          this.scenes.sceneUri(folder.uri, scene.stem),
        ),
      );
    }
    return { projectCount, scenes };
  }

}
