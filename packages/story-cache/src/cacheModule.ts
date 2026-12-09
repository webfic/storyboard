import type { IFileSystem, ISqlDatabaseHost } from '@storyboard/story-host';

import { WorkspaceCaches } from '#cache/workspaceCaches';

export interface CacheModuleDependencies {
  readonly sqlDatabaseHost: ISqlDatabaseHost;
  readonly fileSystem: IFileSystem;
}

export function buildCacheModule(dependencies: CacheModuleDependencies): WorkspaceCaches {
  return new WorkspaceCaches({ host: dependencies.sqlDatabaseHost, fileSystem: dependencies.fileSystem });
}
