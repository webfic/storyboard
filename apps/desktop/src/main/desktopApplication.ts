import { existsSync } from 'node:fs';
import path from 'node:path';

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
} from 'electron';

import { StoryboardApplication } from '@storyboard/story-app';
import {
  STORYBOARD_RELATIVE_PATHS,
  type StoryUri,
  type StoryWorkspaceFolder,
} from '@storyboard/story-format';
import {
  NodeCliRunner,
  NodeFileSystem,
  NodeHostProcess,
  NodeSqlDatabaseHost,
  killRunningCliChildren,
} from '@storyboard/story-host-node';
import { SingleWorkspaceLocator } from '@storyboard/story-host';
import { getStoryboardProjectPaths } from '@storyboard/story-model';
import { NodeUri } from '@storyboard/story-host-node';
import type { SettingsConfigFiles } from '@storyboard/story-rpc';
import { ScreenRpcHandlers, ScreenRpcServer } from '@storyboard/story-rpc-host';
import {
  ConfigBridge,
  SecretStore,
} from '@storyboard/story-settings';
import { createEnvironmentSecretStorage, createFileConfiguration, createFileSecretStorage, resolveStoryboardHomePaths, resolveWorkspaceConfigFile, type StoryboardHomePaths } from '@storyboard/story-host-node';
import type { FileConfiguration } from '@storyboard/story-settings';
import type { DisposableHandle } from '@storyboard/story-contracts';

import { DesktopLogger } from '@/main/desktopLogger';
import { DesktopWindow } from '@/main/desktopWindow';
import { IpcRpcChannel } from '@/main/ipcRpcChannel';
import { WorkFolderWatcher } from '@/main/workFolderWatcher';
import { WorkspacePicker, type WorkFolderPurpose } from '@/main/workspacePicker';
import { currentWorkChannel } from '@/preload/hostChannels';

interface OpenWork {
  readonly title: string;
  readonly root: StoryUri;
}

interface CurrentWorkDescription {
  readonly title: string;
  readonly needsSetup: boolean;
}

interface RunningEngine {
  readonly application: StoryboardApplication;
  readonly server: ScreenRpcServer;
  readonly folderWatch: DisposableHandle | undefined;
}

export interface DesktopApplicationOptions {
  readonly bundleDirectory: string;
}

export class DesktopApplication {
  private readonly logger: DesktopLogger = new DesktopLogger();
  private readonly homePaths: StoryboardHomePaths = resolveStoryboardHomePaths();
  private readonly picker: WorkspacePicker = new WorkspacePicker({
    dialog,
    storyboardHome: this.homePaths.home,
  });
  private readonly window: DesktopWindow;
  private engine: RunningEngine | undefined;
  private channel: IpcRpcChannel | undefined;
  private channelSubscription: DisposableHandle | undefined;
  private work: OpenWork | undefined;
  private newWorkFolder: NodeUri | undefined;

  public constructor(options: DesktopApplicationOptions) {
    this.window = new DesktopWindow({ bundleDirectory: options.bundleDirectory });
  }

  public async start(): Promise<void> {
    ipcMain.handle(currentWorkChannel, () => this.describeCurrentWork());
    Menu.setApplicationMenu(Menu.buildFromTemplate(this.menuTemplate()));

    await this.switchWork(this.picker.lastWorkPath());
    const browserWindow: BrowserWindow = this.window.open();
    this.channel = new IpcRpcChannel(ipcMain, browserWindow.webContents);
    this.attachEngineToWindow();
  }

  public async dispose(): Promise<void> {
    this.channelSubscription?.dispose();
    killRunningCliChildren();
    await this.stopEngine();
  }

  private async stopEngine(): Promise<void> {
    this.engine?.folderWatch?.dispose();
    await this.engine?.application.dispose();
    this.engine = undefined;
  }

  private describeCurrentWork(): CurrentWorkDescription | null {
    if (this.work !== undefined) {
      return { title: this.work.title, needsSetup: false };
    }
    return this.newWorkFolder === undefined
      ? null
      : { title: path.basename(this.newWorkFolder.fsPath), needsSetup: true };
  }

  private async openWork(purpose: WorkFolderPurpose): Promise<void> {
    const workPath: string | undefined = await this.picker.choose(purpose);
    if (workPath === undefined) {
      return;
    }

    await this.switchWork(workPath);
    this.window.reload();
  }

  private readonly reopenCreatedWork = (): void => {
    const createdFolder: NodeUri | undefined = this.newWorkFolder;
    if (createdFolder === undefined) {
      return;
    }
    setTimeout(() => void this.reopenAfterAnswerIsSent(createdFolder.fsPath), 0);
  };

  private async reopenAfterAnswerIsSent(workPath: string): Promise<void> {
    await this.switchWork(workPath);
    this.window.reload();
  }

  private async switchWork(workPath: string | undefined): Promise<void> {
    await this.stopEngine();
    this.work = workPath === undefined ? undefined : this.readWork(workPath);
    this.newWorkFolder = workPath !== undefined && this.work === undefined ? NodeUri.file(workPath) : undefined;
    this.engine = this.createEngine(workPath);
    this.work = await this.titleWork(this.work, this.engine.application);
    this.attachEngineToWindow();
  }

  private async titleWork(
    work: OpenWork | undefined,
    application: StoryboardApplication,
  ): Promise<OpenWork | undefined> {
    if (work === undefined) {
      return undefined;
    }
    try {
      const name: string = (await application.project.read(work.root)).name.trim();
      return name.length > 0 ? { ...work, title: name } : work;
    } catch (error: unknown) {
      this.logger.warn(`작품 이름을 읽지 못해 폴더 이름을 씁니다: ${String(error)}`);
      return work;
    }
  }

  private attachEngineToWindow(): void {
    this.channelSubscription?.dispose();
    this.channelSubscription =
      this.channel === undefined || this.engine === undefined
        ? undefined
        : this.engine.server.attach(this.channel);
  }

  private readWork(workPath: string): OpenWork | undefined {
    const isWork: boolean = existsSync(path.join(workPath, STORYBOARD_RELATIVE_PATHS.projectJson));
    return isWork ? { title: path.basename(workPath), root: NodeUri.file(workPath) } : undefined;
  }

  private createEngine(workPath: string | undefined): RunningEngine {
    const root: NodeUri = NodeUri.file(workPath ?? this.homePaths.home);
    const folder: StoryWorkspaceFolder = { uri: root, name: path.basename(root.fsPath) };
    const workspaceConfigFile: string | undefined =
      this.work === undefined ? undefined : resolveWorkspaceConfigFile(root.fsPath);
    const configuration: FileConfiguration = createFileConfiguration({
      userConfigFile: this.homePaths.configFile,
      ...(workspaceConfigFile === undefined ? {} : { workspaceConfigFile }),
      onUnknownKey: (warning) => this.logger.warn(warning.message),
    });
    let server: ScreenRpcServer | undefined = undefined;
    const publish = (method: string, payload: unknown): void => server?.publish(method, payload);
    const application: StoryboardApplication = new StoryboardApplication(
      {
        fileSystem: new NodeFileSystem(),
        workspaceLocator: new SingleWorkspaceLocator(folder),
        logger: this.logger,
        secretStore: new SecretStore(
          createEnvironmentSecretStorage(createFileSecretStorage(this.homePaths.secretsFile)),
        ),
        configBridge: new ConfigBridge({ getConfiguration: () => configuration }),
        sqlDatabaseHost: new NodeSqlDatabaseHost(),
        hostProcess: new NodeHostProcess(),
        cliRunner: new NodeCliRunner(),
        usageObserver: {
          record: async (workspaceRoot: StoryUri): Promise<void> =>
            publish('usage.changed', await application.usageLedger.getSummary(workspaceRoot)),
        },
        resourceRoots: [
          NodeUri.file(this.homePaths.home),
          ...(this.work === undefined ? [] : [getStoryboardProjectPaths(root).metadataDirectory]),
        ],
      },
      { generator: `storyboard-desktop@${app.getVersion()}`, lockOwner: 'desktop' },
    );

    const handlers: ScreenRpcHandlers = new ScreenRpcHandlers({
      app: application,
      getProjectRoot: async (): Promise<StoryUri | undefined> => this.work?.root,
      parseUri: (text: string): StoryUri => NodeUri.parse(text),
      configFiles: (): SettingsConfigFiles => ({
        user: this.homePaths.configFile,
        ...(workspaceConfigFile === undefined ? {} : { workspace: workspaceConfigFile }),
      }),
      publish,
      getNewWorkFolder: (): StoryUri | undefined => this.newWorkFolder,
      onWorkCreated: this.reopenCreatedWork,
    });
    server = new ScreenRpcServer({ handlers: handlers.all() });
    const folderWatch: DisposableHandle | undefined =
      this.work === undefined
        ? undefined
        : new WorkFolderWatcher({ folderPath: root.fsPath, onChange: (change) => publish(change, {}) }).start();
    return { application, server, folderWatch };
  }

  private menuTemplate(): MenuItemConstructorOptions[] {
    const fileMenu: MenuItemConstructorOptions = {
      label: '파일',
      submenu: [
        { label: '새 작품…', accelerator: 'CmdOrCtrl+N', click: (): void => void this.openWork('create') },
        { label: '작품 열기…', accelerator: 'CmdOrCtrl+O', click: (): void => void this.openWork('open') },
        { type: 'separator' },
        { role: 'quit', label: '끝내기' },
      ],
    };
    const appMenu: MenuItemConstructorOptions[] = process.platform === 'darwin' ? [{ role: 'appMenu' }] : [];
    return [...appMenu, fileMenu, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }];
  }
}
