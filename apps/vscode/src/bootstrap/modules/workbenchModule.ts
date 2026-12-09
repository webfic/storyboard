import * as vscode from 'vscode';

import { OpenRelationGraphCommand } from '@/presentation/commands/openRelationGraphCommand';
import { OpenSettingsCommand } from '@/presentation/commands/openSettingsCommand';
import {
  ChooseProviderCommand,
  ProviderChooser,
} from '@/presentation/commands/chooseProviderCommand';
import { resolveStoryboardWorkspaceRoot } from '@/infrastructure/vscode/workspace';
import { RelationGraphProvider } from '@/presentation/providers/RelationGraphProvider';
import { SettingsPanelProvider } from '@/presentation/providers/SettingsPanelProvider';
import { SidebarStudioProvider } from '@/presentation/providers/SidebarStudioProvider';
import { StudioToolDiagnostics } from '@/presentation/providers/studioToolDiagnostics';
import { ProviderStatusBarItem } from '@/presentation/statusBar/providerStatusBarItem';

import { CommandRegistrar } from '@/bootstrap/commandRegistrar';
import { DisposableStore } from '@/bootstrap/lifecycle/disposableStore';
import type { IApplicationModule } from '@/bootstrap/lifecycle/applicationModule';
import type { IPlatformServices } from '@/bootstrap/modules/platformModule';

export class WorkbenchModule implements IApplicationModule {
  private readonly disposables: DisposableStore = new DisposableStore();

  public constructor(private readonly platform: IPlatformServices) {}

  public initialize(context: vscode.ExtensionContext): void {
    const {
      aiGateway,
      cards,
      drafts,
      homeStores,
      interviews,
      logger,
      memory,
      project,
      proposalReviewService,
      settings,
      studio,
      studioLauncher,
    } = this.platform;
    const configFiles = (): { readonly user: string; readonly workspace?: string } => ({
      user: homeStores.paths.configFile,
      ...(homeStores.workspaceConfigFile === undefined
        ? {}
        : { workspace: homeStores.workspaceConfigFile }),
    });
    const relationGraphPanel: RelationGraphProvider = new RelationGraphProvider({
      aiGateway,
      cards,
    });
    const settingsPanel: SettingsPanelProvider = new SettingsPanelProvider({
      aiGateway,
      settings,
      configFiles,
      contract: { project, cards },
    });

    this.disposables.add(
      new SidebarStudioProvider(
        context.extensionUri,
        studio.sessions,
        studio,
        aiGateway,
        cards,
        new StudioToolDiagnostics(),
        proposalReviewService,
        studio.followUps,
        { drafts, memory, project },
        interviews,
        studioLauncher,
        logger,
      ).register(),
      new CommandRegistrar().register([
        new OpenRelationGraphCommand(context, relationGraphPanel),
        new OpenSettingsCommand(context, settingsPanel),
        new ChooseProviderCommand({ settings, aiGateway }),
      ]),
      new ProviderStatusBarItem({ settings, configFiles }).register(),
      relationGraphPanel,
      settingsPanel,
    );

    void resolveStoryboardWorkspaceRoot().then((root) => {
      if (root !== undefined) {
        return new ProviderChooser({ settings, aiGateway }).nudge();
      }

      return undefined;
    });
  }

  public dispose(): void {
    this.disposables.dispose();
  }
}
