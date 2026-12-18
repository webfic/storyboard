import * as vscode from 'vscode';

import { OpenRelationGraphCommand } from '@/presentation/commands/openRelationGraphCommand';
import { OpenChronologyCommand } from '@/presentation/commands/openChronologyCommand';
import { OpenSettingsCommand } from '@/presentation/commands/openSettingsCommand';
import {
  ChooseProviderCommand,
  ProviderChooser,
} from '@/presentation/commands/chooseProviderCommand';
import { resolveStoryboardWorkspaceRoot } from '@/infrastructure/vscode/workspace';
import { RelationGraphProvider } from '@/presentation/providers/RelationGraphProvider';
import { ChronologyPanelProvider } from '@/presentation/providers/ChronologyPanelProvider';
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
      ai,
      cards,
      drafts,
      homeStores,
      interviews,
      logger,
      project,
      proposalReviewService,
      settings,
      studio,
      studioLauncher,
      studioQuestions,
      chronologyBoard,
    } = this.platform;
    const configFiles = (): { readonly user: string; readonly workspace?: string } => ({
      user: homeStores.paths.configFile,
      ...(homeStores.workspaceConfigFile === undefined
        ? {}
        : { workspace: homeStores.workspaceConfigFile }),
    });
    const relationGraphPanel: RelationGraphProvider = new RelationGraphProvider({
      ai,
      cards,
    });
    const chronologyPanel: ChronologyPanelProvider = new ChronologyPanelProvider({
      board: chronologyBoard,
      questions: studioQuestions,
    });
    const settingsPanel: SettingsPanelProvider = new SettingsPanelProvider({
      ai,
      settings,
      configFiles,
      contract: { project, cards },
    });

    this.disposables.add(
      new SidebarStudioProvider(
        context.extensionUri,
        studio.sessions,
        studio,
        cards,
        new StudioToolDiagnostics(),
        proposalReviewService,
        studio.followUps,
        { drafts, project },
        interviews,
        studioQuestions,
        studioLauncher,
        logger,
      ).register(),
      new CommandRegistrar().register([
        new OpenRelationGraphCommand(context, relationGraphPanel),
        new OpenChronologyCommand(context, chronologyPanel),
        new OpenSettingsCommand(context, settingsPanel),
        new ChooseProviderCommand({ settings, ai }),
      ]),
      new ProviderStatusBarItem({ settings, configFiles }).register(),
      relationGraphPanel,
      chronologyPanel,
      settingsPanel,
    );

    void resolveStoryboardWorkspaceRoot().then((root) => {
      if (root !== undefined) {
        return new ProviderChooser({ settings, ai }).nudge();
      }

      return undefined;
    });
  }

  public dispose(): void {
    this.disposables.dispose();
  }
}
