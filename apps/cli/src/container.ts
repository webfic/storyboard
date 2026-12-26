import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  getStoryboardProjectPaths,
  NodeUri,
} from '@storyboard/story-model';
import {
  STORYBOARD_RELATIVE_PATHS,
  type StoryUri,
  type StoryWorkspaceFolder,
} from '@storyboard/story-format';
import type { TraceRunOutcome } from '@storyboard/story-contracts';
import { type IUsageSink } from '@storyboard/story-host';
import {
  StoryboardApplication,
  type ParameterReport,
  type RunParameters,
  type WorkspaceStatus,
} from '@storyboard/story-app';
import type { ResourceOverrideReport } from '@storyboard/story-app';
import {
  ConfigBridge,
  type ConfigBridgeDependencies,
  SecretStore,
} from '@storyboard/story-settings';

import type { IStoryboardLogger } from '@storyboard/story-host';

import { NodeFileSystem, NodeSqlDatabaseHost, NodeWorkspaceLocator } from '@storyboard/story-host-node';
import { PauseRequests } from '@/adapters/pauseRequests';
import type { IPrompter } from '@/adapters/prompter';
import { LineRunProgress, type IRunProgress } from '@/adapters/runProgress';
import { resolveCliPaths, type CliPaths } from '@/adapters/paths';
import {
  configurationTargets,
  createEnvironmentSecretStorage,
  createFileConfiguration,
  createFileSecretStorage,
  resolveStoryboardHomePaths,
  resolveWorkspaceConfigFile,
  type ConfigurationTarget,
  type FileConfiguration,
  type StoryboardHomePaths,
} from '@storyboard/story-settings';

export interface CliContainer extends Pick<
  StoryboardApplication,
  | 'drafts'
  | 'manuscript'
  | 'cards'
  | 'scenes'
  | 'memory'
  | 'novel'
  | 'studio'
  | 'notes'
  | 'interviews'
  | 'project'
  | 'chronology'
  | 'draftConfirmations'
  | 'workspace'
  | 'runGate'
  | 'ai'
  | 'settings'
  | 'logger'
  | 'usageMeter'
> {
  readonly workspaceRoot: StoryUri;
  readonly homePaths: StoryboardHomePaths;
  readonly loadResourceOverrides: () => Promise<ResourceOverrideReport>;
  readonly describeParameters: () => Promise<ParameterReport>;
  readonly describeWorkspace: () => Promise<WorkspaceStatus>;
  readonly closeAmbientTraceRun: (outcome: TraceRunOutcome) => Promise<void>;
  readonly dispose: () => Promise<void>;
  readonly workspaceConfigFile: string | undefined;
  readonly configWriteFile: string;
  readonly canPrompt: boolean;
  readonly fileSystem: NodeFileSystem;
  readonly progress: IRunProgress;
  readonly pauseRequests: PauseRequests;
  readonly prompter?: IPrompter;
  readonly version: string;
}

export interface CliContainerOptions {
  readonly workspacePath: string;
  readonly logger: IStoryboardLogger;
  readonly progress?: IRunProgress;
  readonly pauseRequests?: PauseRequests;
  readonly prompter?: IPrompter;
  readonly canPrompt: boolean;
  readonly version: string;
  readonly provider?: string;
  readonly model?: string;
  readonly reviseMaxIterations?: number;
  readonly configWriteTarget?: ConfigurationTarget;
  readonly usageSink?: IUsageSink;
  readonly runParameters?: RunParameters;
}

function createCommandLineConfigOverrides(options: CliContainerOptions): Record<string, unknown> {
  const overrides: Record<string, unknown> = { ...options.runParameters?.configOverrides };

  if (options.provider !== undefined) {
    overrides['ai.provider.default'] = options.provider;
    const everyTaskFollowsCommandLineProvider: Record<string, unknown> = {};
    overrides['tasks'] = everyTaskFollowsCommandLineProvider;

    if (options.model !== undefined) {
      overrides[`providers.${options.provider}.model`] = options.model;
    }
  }

  if (options.reviseMaxIterations !== undefined) {
    overrides['revise.loop.maxIterations'] = options.reviseMaxIterations;
  }

  return overrides;
}

export function createCliContainer(options: CliContainerOptions): CliContainer {
  const paths: CliPaths = resolveCliPaths(process.env);
  const homePaths: StoryboardHomePaths = resolveStoryboardHomePaths();
  const workspaceRoot: NodeUri = NodeUri.file(options.workspacePath);
  const folder: StoryWorkspaceFolder = { uri: workspaceRoot, name: 'workspace' };

  const fileSystem: NodeFileSystem = new NodeFileSystem();
  const secretStore: SecretStore = new SecretStore(
    createEnvironmentSecretStorage(createFileSecretStorage(paths.secretsFile)),
  );
  const isWorkspace: boolean = existsSync(
    join(options.workspacePath, STORYBOARD_RELATIVE_PATHS.projectJson),
  );
  const workspaceConfigFile: string | undefined = isWorkspace
    ? resolveWorkspaceConfigFile(workspaceRoot.fsPath)
    : undefined;
  const configuration: FileConfiguration = createFileConfiguration({
    userConfigFile: paths.configFile,
    ...(workspaceConfigFile === undefined ? {} : { workspaceConfigFile }),
    overrides: createCommandLineConfigOverrides(options),
    onUnknownKey: (warning) => options.logger.warn(warning.message),
  });
  const configBridgeDependencies: ConfigBridgeDependencies = {
    getConfiguration: () => configuration,
    ...(options.configWriteTarget === undefined ? {} : { writeTarget: options.configWriteTarget }),
    ...(options.runParameters === undefined
      ? {}
      : { generationKnobOverrides: options.runParameters.generationKnobs }),
  };
  const configBridge: ConfigBridge = new ConfigBridge(configBridgeDependencies);

  const application: StoryboardApplication = new StoryboardApplication(
    {
      fileSystem,
      workspaceLocator: new NodeWorkspaceLocator(folder),
      logger: options.logger,
      secretStore,
      configBridge,
      sqlDatabaseHost: new NodeSqlDatabaseHost(),
      ...(options.usageSink === undefined ? {} : { usageObserver: options.usageSink }),
      ...(options.runParameters === undefined ? {} : { runParameters: options.runParameters }),
      resourceRoots: [
        NodeUri.file(homePaths.home),
        getStoryboardProjectPaths(workspaceRoot).metadataDirectory,
      ],
    },
    {
      generator: `storyboard@${options.version}`,
      lockOwner: 'cli',
    },
  );

  return {
    drafts: application.drafts,
    manuscript: application.manuscript,
    cards: application.cards,
    scenes: application.scenes,
    memory: application.memory,
    novel: application.novel,
    studio: application.studio,
    notes: application.notes,
    interviews: application.interviews,
    project: application.project,
    chronology: application.chronology,
    draftConfirmations: application.draftConfirmations,
    workspace: application.workspace,
    runGate: application.runGate,
    ai: application.ai,
    settings: application.settings,
    logger: application.logger,
    usageMeter: application.usageMeter,
    fileSystem,
    workspaceRoot,
    version: options.version,
    canPrompt: options.canPrompt,
    progress: options.progress ?? new LineRunProgress(options.logger),
    pauseRequests: options.pauseRequests ?? new PauseRequests(),
    ...(options.prompter === undefined ? {} : { prompter: options.prompter }),
    homePaths,
    loadResourceOverrides: () => application.loadResourceOverrides(),
    describeParameters: () => application.describeParameters(),
    describeWorkspace: () => application.describeWorkspace(workspaceRoot),
    closeAmbientTraceRun: (outcome) => application.closeAmbientTraceRun(workspaceRoot, outcome),
    dispose: () => application.dispose(),
    workspaceConfigFile,
    configWriteFile:
      configuration.targetFile(options.configWriteTarget ?? configurationTargets.user) ??
      paths.configFile,
  };
}
