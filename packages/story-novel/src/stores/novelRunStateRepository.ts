import { getStoryboardProjectPaths } from '@storyboard/story-model';
import type {
  IProjectRepository,
  NovelRunState,
} from '@storyboard/story-model';
import type {
  StoryboardProject,
  StoryUri,
} from '@storyboard/story-format';

import { RunStore } from '@storyboard/story-cache';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { INovelRunStateRepository } from '#novel/ports/novelPipelinePorts';

export class NovelRunStateRepository implements INovelRunStateRepository {
  public constructor(
    private readonly caches: WorkspaceCaches,
    private readonly project: IProjectRepository,
  ) {}

  public async readExisting(workspaceRoot: StoryUri): Promise<NovelRunState | undefined> {
    try {
      return (await this.openStore(workspaceRoot)).findLatestNovelRun();
    } catch {
      return undefined;
    }
  }

  public async loadProject(workspaceRoot: StoryUri): Promise<StoryboardProject> {
    return await this.project.read(getStoryboardProjectPaths(workspaceRoot).projectJson);
  }

  public async save(workspaceRoot: StoryUri, state: NovelRunState): Promise<void> {
    (await this.openStore(workspaceRoot)).saveNovelRun(state);
  }

  private async openStore(workspaceRoot: StoryUri): Promise<RunStore> {
    return new RunStore(await this.caches.open(workspaceRoot));
  }
}
