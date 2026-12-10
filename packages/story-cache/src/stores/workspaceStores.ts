import type { StoryUri } from '@storyboard/story-model';

import type {
  IDraftRevisionStore,
  IRunStore,
  ISessionStore,
  IWorkspaceStores,
} from '#cache/ports/workspaceStores';
import { SessionStore } from '#cache/stores/sessionStore';
import type { WorkspaceCaches } from '#cache/workspaceCaches';
import { DraftRevisionStore } from '#cache/stores/draftRevisionStore';
import { RunStore } from '#cache/stores/runStore';
import type { IFileSystem } from '@storyboard/story-host';

export interface WorkspaceStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
}

export class WorkspaceStores implements IWorkspaceStores {
  public constructor(private readonly dependencies: WorkspaceStoresDependencies) {}

  public async openSessions(workspaceRoot: StoryUri): Promise<ISessionStore> {
    return new SessionStore(await this.dependencies.caches.open(workspaceRoot));
  }

  public async openRuns(workspaceRoot: StoryUri): Promise<IRunStore> {
    return new RunStore(await this.dependencies.caches.open(workspaceRoot));
  }

  public openDraftRevisions(workspaceRoot: StoryUri): IDraftRevisionStore {
    return new DraftRevisionStore({ fileSystem: this.dependencies.fileSystem, workspaceRoot });
  }
}
