import { StoryboardApplication } from '@storyboard/story-app';
import type { UsageRecord } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { IStoryboardLogger, IUsageSink } from '@storyboard/story-host';
import {
  NodeFileSystem,
  NodeHostProcess,
  NodeSqlDatabaseHost,
} from '@storyboard/story-host-node';
import { SingleWorkspaceLocator } from '@storyboard/story-host';
import { getStoryboardProjectPaths } from '@storyboard/story-model';
import { NodeUri } from '@storyboard/story-host-node';
import {
  ConfigBridge,
  SecretStore,
} from '@storyboard/story-settings';
import { createFileConfiguration, createFileSecretStorage, resolveStoryboardHomePaths, resolveWorkspaceConfigFile, type StoryboardHomePaths } from '@storyboard/story-host-node';
import type { FileConfiguration } from '@storyboard/story-settings';

export interface HarnessApplicationOptions {
  readonly workspacePath: string;
  readonly provider?: string;
  readonly model?: string;
  readonly onUsage: (record: UsageRecord) => void;
}

export interface HarnessApplication {
  readonly application: StoryboardApplication;
  readonly workspaceRoot: StoryUri;
}

export const harnessLogger: IStoryboardLogger = {
  info: (): void => undefined,
  warn: (message: string): void => console.log(`[warn] ${message}`),
  error: (message: string, error?: unknown): void =>
    console.log(`[error] ${message}${error === undefined ? '' : ` ${String(error)}`}`),
  show: (): void => undefined,
};

function createProviderOverrides(options: HarnessApplicationOptions): Record<string, unknown> {
  if (options.provider === undefined) {
    return {};
  }

  const everyTaskFollowsHarnessProvider: Record<string, unknown> = {};
  return {
    'ai.provider.default': options.provider,
    tasks: everyTaskFollowsHarnessProvider,
    ...(options.model === undefined ? {} : { [`providers.${options.provider}.model`]: options.model }),
  };
}

export function createHarnessApplication(options: HarnessApplicationOptions): HarnessApplication {
  const homePaths: StoryboardHomePaths = resolveStoryboardHomePaths(process.env);
  const workspaceRoot: NodeUri = NodeUri.file(options.workspacePath);
  const configuration: FileConfiguration = createFileConfiguration({
    userConfigFile: homePaths.configFile,
    workspaceConfigFile: resolveWorkspaceConfigFile(options.workspacePath),
    overrides: createProviderOverrides(options),
    onUnknownKey: (warning): void => harnessLogger.warn(warning.message),
  });
  const usageObserver: IUsageSink = {
    record: async (_workspaceRoot: StoryUri, usage: UsageRecord): Promise<void> =>
      options.onUsage(usage),
  };

  const application: StoryboardApplication = new StoryboardApplication(
    {
      fileSystem: new NodeFileSystem(),
      workspaceLocator: new SingleWorkspaceLocator({ uri: workspaceRoot, name: 'harness' }),
      logger: harnessLogger,
      secretStore: new SecretStore(createFileSecretStorage(homePaths.secretsFile)),
      configBridge: new ConfigBridge({ getConfiguration: () => configuration }),
      sqlDatabaseHost: new NodeSqlDatabaseHost(),
      hostProcess: new NodeHostProcess(),
      usageObserver,
      resourceRoots: [
        NodeUri.file(homePaths.home),
        getStoryboardProjectPaths(workspaceRoot).metadataDirectory,
      ],
    },
    { generator: 'storyboard-harness', lockOwner: 'cli' },
  );

  return { application, workspaceRoot };
}
