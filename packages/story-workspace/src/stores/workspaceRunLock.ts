import type {
  WorkspaceRunLockHolder,
  WorkspaceRunLockRecord,
} from '@storyboard/story-model';
import type {
  StoryUri,
} from '@storyboard/story-format';

import type { CacheDatabase } from '@storyboard/story-cache';
import type { IHostProcess } from '@storyboard/story-host';
import { RunLockStore, type AcquireWorkspaceRunLockResult } from '#workspace/stores/runLockStore';
import type { WorkspaceCaches } from '@storyboard/story-cache';

export interface WorkspaceRunLocksDependencies {
  readonly caches: WorkspaceCaches;
  readonly hostProcess: IHostProcess;
  readonly now?: () => Date;
  readonly isHolderGone?: (record: WorkspaceRunLockRecord) => boolean;
}

export class WorkspaceRunLocks {
  public constructor(private readonly dependencies: WorkspaceRunLocksDependencies) {}

  public async readHolder(workspaceRoot: StoryUri): Promise<WorkspaceRunLockRecord | undefined> {
    return (await this.openStore(workspaceRoot)).readHolder();
  }

  public async acquire(
    workspaceRoot: StoryUri,
    holder: WorkspaceRunLockHolder,
  ): Promise<AcquireWorkspaceRunLockResult> {
    return (await this.openStore(workspaceRoot)).acquire(holder);
  }

  private async openStore(workspaceRoot: StoryUri): Promise<RunLockStore> {
    const database: CacheDatabase = await this.dependencies.caches.open(workspaceRoot);

    return new RunLockStore({
      database,
      hostProcess: this.dependencies.hostProcess,
      ...(this.dependencies.now === undefined ? {} : { now: this.dependencies.now }),
      ...(this.dependencies.isHolderGone === undefined
        ? {}
        : { isHolderGone: this.dependencies.isHolderGone }),
    });
  }
}
