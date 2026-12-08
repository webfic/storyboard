import type { StoryUri } from '@storyboard/story-model';

import type {
  IDraftRevisionStore,
  IRunStore,
  ISessionStore,
  IWorkspaceStores,
} from '#engine/application/workspaceStores';
import { DraftRevisionStore } from '#engine/persistence/cache/draftRevisionStore';
import { RunStore } from '#engine/persistence/cache/runStore';
import { SessionStore } from '#engine/persistence/cache/sessionStore';
import type { WorkspaceCaches } from '#engine/persistence/cache/workspaceCaches';
import type { IFileSystem } from '#engine/ports/fileSystem';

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
