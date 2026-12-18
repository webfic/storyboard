import { StoryboardApplication } from '@storyboard/story-app';
import type { DisposableHandle } from '@storyboard/story-contracts';
import { STORYBOARD_RELATIVE_PATHS, type StoryUri } from '@storyboard/story-format';
import {
  SingleWorkspaceLocator,
  type IFileSystem,
  type ISqlDatabaseHost,
  type IStoryboardLogger,
} from '@storyboard/story-host';
import {
  FileSystemSecretStorage,
  OpfsFileSystem,
  PreloadedConfigFileAccess,
  WebHostProcess,
  WebUri,
  type OpfsDirectoryHandle,
} from '@storyboard/story-host-web';
import type { SettingsConfigFiles } from '@storyboard/story-rpc';
import { ScreenRpcHandlers, ScreenRpcServer, WorkChangeNotices } from '@storyboard/story-rpc-host';
import { ConfigBridge, LayeredConfiguration, SecretStore } from '@storyboard/story-settings';

import {
  homeStoryboardDirectory,
  type HostAnswers,
  type HostRequest,
  type OpenWorkDescription,
  type PageToWorkerMessage,
  type WorkerToPageMessage,
} from '@/shared/hostMessages';
import { NoticingFileSystem } from '@/worker/noticingFileSystem';
import { WorkerRpcChannel } from '@/worker/workerRpcChannel';
import { WorkShelf } from '@/worker/workShelf';

export interface MobileEngineHostDependencies {
  readonly root: OpfsDirectoryHandle;
  readonly sqlDatabaseHost: ISqlDatabaseHost;
  readonly logger: IStoryboardLogger;
  readonly generator: string;
  readonly postToPage: (message: WorkerToPageMessage) => void;
}

interface RunningWork {
  readonly application: StoryboardApplication;
  readonly attachment: DisposableHandle;
  readonly notices: WorkChangeNotices;
  readonly configAccess: PreloadedConfigFileAccess;
  readonly description: OpenWorkDescription | null;
}

interface WorkFolder {
  readonly folder: string | null;
  readonly root: WebUri;
  readonly isWork: boolean;
}

const configFileName: string = 'config.json';
const secretsFileName: string = 'secrets.json';
const userConfigFile: string = `${homeStoryboardDirectory}/${configFileName}`;
const secretsFile: string = `${homeStoryboardDirectory}/${secretsFileName}`;

export class MobileEngineHost {
  private readonly fileSystem: OpfsFileSystem;
  private readonly shelf: WorkShelf;
  private readonly channel: WorkerRpcChannel;
  private running: RunningWork | undefined;
  private queue: Promise<unknown> = Promise.resolve();

  public constructor(private readonly deps: MobileEngineHostDependencies) {
    this.fileSystem = new OpfsFileSystem(deps.root);
    this.shelf = new WorkShelf(this.fileSystem);
    this.channel = new WorkerRpcChannel(deps.postToPage);
  }

  public readonly receive = (message: PageToWorkerMessage): void => {
    if (message.channel === 'screen') {
      this.channel.receiveFromPage(message.message);
      return;
    }
    void this.answer(message.requestId, message.request);
  };

  private async answer(requestId: string, request: HostRequest): Promise<void> {
    try {
      const answer: unknown = await this.oneAtATime(() => this.handle(request));
      this.deps.postToPage({ channel: 'host-answer', requestId, answer });
    } catch (error: unknown) {
      this.deps.postToPage({
        channel: 'host-answer',
        requestId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private handle(request: HostRequest): Promise<HostAnswers[HostRequest['kind']]> {
    switch (request.kind) {
      case 'list-works':
        return this.shelf.list();
      case 'open-work':
        return this.open(request.folder);
      case 'create-work-folder':
        return this.shelf.createFolder(request.name);
    }
  }

  private oneAtATime<T>(operation: () => Promise<T>): Promise<T> {
    const next: Promise<T> = this.queue.then(operation, operation);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async open(folder: string | null): Promise<OpenWorkDescription | null> {
    await this.stop();
    const workFolder: WorkFolder = await this.locate(folder);
    this.running = await this.start(workFolder);
    return this.running.description;
  }

  private readonly reopenCreatedWork = (folder: string | null): void => {
    setTimeout(() => {
      void this.oneAtATime(() => this.open(folder)).then(
        (work: OpenWorkDescription | null) => this.deps.postToPage({ channel: 'work-changed', work }),
        (error: unknown) => this.deps.logger.error('만든 작품을 다시 열지 못했습니다', error),
      );
    }, 0);
  };

  private async locate(folder: string | null): Promise<WorkFolder> {
    const root: WebUri = WebUri.file(folder === null ? homeStoryboardDirectory : this.shelf.pathOf(folder));
    const projectFile: WebUri = WebUri.file(`${root.path}/${STORYBOARD_RELATIVE_PATHS.projectJson}`);
    const isWork: boolean = folder !== null && (await this.fileSystem.exists(projectFile));
    return { folder, root, isWork };
  }

  private async start(workFolder: WorkFolder): Promise<RunningWork> {
    let server: ScreenRpcServer | undefined = undefined;
    const publish = (method: string, payload: unknown): void => server?.publish(method, payload);
    const notices: WorkChangeNotices = new WorkChangeNotices({ onChange: (change) => publish(change, {}) });
    const workspaceConfigFile: string | undefined = workFolder.isWork
      ? `${workFolder.root.path}/${STORYBOARD_RELATIVE_PATHS.metadataDirectory}/${configFileName}`
      : undefined;
    const configAccess: PreloadedConfigFileAccess = await PreloadedConfigFileAccess.load(
      this.fileSystem,
      workspaceConfigFile === undefined ? [userConfigFile] : [userConfigFile, workspaceConfigFile],
      (error: unknown) => this.deps.logger.error('설정 파일을 쓰지 못했습니다', error),
    );
    const application: StoryboardApplication = this.createApplication(workFolder, {
      fileSystem: new NoticingFileSystem(this.fileSystem, (uri: StoryUri) =>
        notices.notice(uri.path.slice(workFolder.root.path.length)),
      ),
      configAccess,
      workspaceConfigFile,
      publish,
    });
    server = new ScreenRpcServer({
      handlers: this.createHandlers(application, workFolder, { workspaceConfigFile, publish }).all(),
    });
    return {
      application,
      attachment: server.attach(this.channel),
      notices,
      configAccess,
      description: await this.describe(application, workFolder),
    };
  }

  private createApplication(
    workFolder: WorkFolder,
    parts: {
      readonly fileSystem: IFileSystem;
      readonly configAccess: PreloadedConfigFileAccess;
      readonly workspaceConfigFile: string | undefined;
      readonly publish: (method: string, payload: unknown) => void;
    },
  ): StoryboardApplication {
    const configuration: LayeredConfiguration = new LayeredConfiguration(
      {
        userConfigFile,
        ...(parts.workspaceConfigFile === undefined ? {} : { workspaceConfigFile: parts.workspaceConfigFile }),
        onUnknownKey: (warning) => this.deps.logger.warn(warning.message),
      },
      parts.configAccess,
    );
    const application: StoryboardApplication = new StoryboardApplication(
      {
        fileSystem: parts.fileSystem,
        workspaceLocator: new SingleWorkspaceLocator({ uri: workFolder.root, name: workFolder.folder ?? 'home' }),
        logger: this.deps.logger,
        secretStore: new SecretStore(new FileSystemSecretStorage(this.fileSystem, secretsFile)),
        configBridge: new ConfigBridge({ getConfiguration: () => configuration }),
        sqlDatabaseHost: this.deps.sqlDatabaseHost,
        hostProcess: new WebHostProcess(),
        callsProvidersFromBrowser: true,
        usageObserver: {
          record: async (workspaceRoot: StoryUri): Promise<void> =>
            parts.publish('usage.changed', await application.usageLedger.getSummary(workspaceRoot)),
        },
        resourceRoots: [
          WebUri.file(homeStoryboardDirectory),
          ...(workFolder.isWork
            ? [WebUri.file(`${workFolder.root.path}/${STORYBOARD_RELATIVE_PATHS.metadataDirectory}`)]
            : []),
        ],
      },
      { generator: this.deps.generator, lockOwner: 'mobile' },
    );
    return application;
  }

  private createHandlers(
    application: StoryboardApplication,
    workFolder: WorkFolder,
    parts: {
      readonly workspaceConfigFile: string | undefined;
      readonly publish: (method: string, payload: unknown) => void;
    },
  ): ScreenRpcHandlers {
    return new ScreenRpcHandlers({
      app: application,
      getProjectRoot: async (): Promise<StoryUri | undefined> => (workFolder.isWork ? workFolder.root : undefined),
      parseUri: (text: string): StoryUri => WebUri.parse(text),
      configFiles: (): SettingsConfigFiles => ({
        user: userConfigFile,
        ...(parts.workspaceConfigFile === undefined ? {} : { workspace: parts.workspaceConfigFile }),
      }),
      publish: parts.publish,
      getNewWorkFolder: (): StoryUri | undefined =>
        workFolder.folder !== null && !workFolder.isWork ? workFolder.root : undefined,
      onWorkCreated: (): void => this.reopenCreatedWork(workFolder.folder),
    });
  }

  private async describe(
    application: StoryboardApplication,
    workFolder: WorkFolder,
  ): Promise<OpenWorkDescription | null> {
    if (workFolder.folder === null) {
      return null;
    }
    if (!workFolder.isWork) {
      return { folder: workFolder.folder, title: workFolder.folder, needsSetup: true };
    }
    try {
      const name: string = (await application.project.read(workFolder.root)).name.trim();
      return { folder: workFolder.folder, title: name.length > 0 ? name : workFolder.folder, needsSetup: false };
    } catch (error: unknown) {
      this.deps.logger.warn(`작품 이름을 읽지 못해 폴더 이름을 씁니다: ${String(error)}`);
      return { folder: workFolder.folder, title: workFolder.folder, needsSetup: false };
    }
  }

  private async stop(): Promise<void> {
    const running: RunningWork | undefined = this.running;
    this.running = undefined;
    if (running === undefined) {
      return;
    }
    running.attachment.dispose();
    running.notices.dispose();
    await running.configAccess.whenWritten();
    await running.application.dispose();
  }
}
