import { RevisionPlanRecorder } from '@storyboard/story-drafts';
import { WorkspaceStores } from '@storyboard/story-engine';
import { WorkspaceCaches } from '@storyboard/story-cache';
import { type IFileSystem } from '@storyboard/story-host';
import { MemorySqlDatabaseHost } from "@storyboard/story-host-node"

const fileSystemThatOnlyMakesDirectories: IFileSystem = {
  createDirectory: async (): Promise<void> => undefined
} as unknown as IFileSystem

export function createMemoryCaches(): WorkspaceCaches {
  return new WorkspaceCaches({ host: new MemorySqlDatabaseHost(), fileSystem: fileSystemThatOnlyMakesDirectories })
}

export function createMemoryWorkspaceStores(
  fileSystem: IFileSystem,
  caches: WorkspaceCaches = createMemoryCaches()
): WorkspaceStores {
  return new WorkspaceStores({ fileSystem, caches })
}

export function createMemoryRevisionPlans(caches: WorkspaceCaches = createMemoryCaches()): RevisionPlanRecorder {
  return new RevisionPlanRecorder({ fileSystem: fileSystemThatOnlyMakesDirectories, caches })
}
