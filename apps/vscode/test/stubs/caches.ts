import { RevisionPlanRecorder } from '@storyboard/story-drafts';
import { WorkspaceStores } from '@storyboard/story-cache';
import { WorkspaceCaches } from '@storyboard/story-cache';
import { type IFileSystem } from '@storyboard/story-host';
import { MemorySqlDatabaseHost } from "../../../../packages/story-host-node/src/nodeSqlDatabase"

const fileSystemThatOnlyMakesDirectories: IFileSystem = {
  createDirectory: async (): Promise<void> => undefined
} as unknown as IFileSystem

export function createMemoryCaches(): WorkspaceCaches {
  return new WorkspaceCaches({ host: new MemorySqlDatabaseHost(), fileSystem: fileSystemThatOnlyMakesDirectories })
}

export function createMemoryWorkspaceStores(
  caches: WorkspaceCaches = createMemoryCaches()
): WorkspaceStores {
  return new WorkspaceStores({ caches })
}

export function createMemoryRevisionPlans(caches: WorkspaceCaches = createMemoryCaches()): RevisionPlanRecorder {
  return new RevisionPlanRecorder({ fileSystem: fileSystemThatOnlyMakesDirectories, caches })
}
