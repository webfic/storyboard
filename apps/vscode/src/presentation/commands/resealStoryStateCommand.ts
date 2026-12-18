import { storyboardCommandIds } from '@/contributionIds';
import type { IExtensionCommand } from '@/presentation/commands/extensionCommand';
import * as vscode from 'vscode';

import type { IStoryboardLogger } from '@storyboard/story-host';
import type {
  DraftManager,
  MemoryManager,
  StoryMemoryAudit,
  StoryStateReseal,
} from '@storyboard/story-app';
import type { SceneListItem } from '@storyboard/story-contracts';
import { formatSceneOrderRanges } from '@storyboard/story-format';
import { getTargetWorkspaceFolder, hasStoryboardProject } from '@/infrastructure/vscode/workspace';
import { showStoryboardFailure } from '@/presentation/notifications/showStoryboardFailure';

export type ResealStoryStateCommandDependencies = {
  readonly memory: Pick<MemoryManager, 'auditStoryState' | 'resealStoryState'>;
  readonly drafts: Pick<DraftManager, 'listScenes'>;
  readonly logger: IStoryboardLogger;
};

const resealAction: string = '다시 봉인';

export class ResealStoryStateCommand implements IExtensionCommand {
  public readonly id: string = storyboardCommandIds.stateReseal;

  public constructor(private readonly dependencies: ResealStoryStateCommandDependencies) {}

  public async run(): Promise<void> {
    const workspaceFolder: vscode.WorkspaceFolder | undefined = await getTargetWorkspaceFolder();

    if (!workspaceFolder) {
      return;
    }

    if (!(await hasStoryboardProject(workspaceFolder))) {
      await vscode.window.showWarningMessage('Storyboard 프로젝트가 아닙니다.');
      return;
    }

    const { memory, logger } = this.dependencies;

    try {
      const stale: readonly string[] = await this.describeStale(workspaceFolder.uri);

      if (stale.length === 0) {
        await vscode.window.showInformationMessage('다시 봉인할 낡은 항목이 없습니다.');
        return;
      }

      const confirmed: string | undefined = await vscode.window.showWarningMessage(
        `다시 봉인할 것: ${stale.join(', ')}. 지금의 카드·씬 기준으로 다시 봉인하고, 초안은 다시 만들지 않습니다.`,
        { modal: true },
        resealAction,
      );

      if (confirmed !== resealAction) {
        return;
      }

      const resealed: StoryStateReseal = await memory.resealStoryState(workspaceFolder.uri);

      await vscode.window.showInformationMessage(this.describeResealed(resealed));
    } catch (error) {
      logger.error(
        'Story state reseal failed',
        error instanceof Error ? error : new Error(String(error)),
      );
      logger.show();
      await showStoryboardFailure('이야기 상태 원장을 다시 봉인하지 못했습니다.');
    }
  }

  private async describeStale(workspaceRoot: vscode.Uri): Promise<readonly string[]> {
    const { audit }: StoryMemoryAudit =
      await this.dependencies.memory.auditStoryState(workspaceRoot);
    const scenes: readonly SceneListItem[] =
      await this.dependencies.drafts.listScenes(workspaceRoot);
    const staleDraftCount: number = scenes.filter(({ status }) => status === 'stale').length;

    return [
      ...(audit.staleSceneOrders.length === 0
        ? []
        : [
            `씬 ${formatSceneOrderRanges(audit.staleSceneOrders)}의 원장 항목 ${audit.staleEntryCount}개`,
          ]),
      ...(staleDraftCount === 0 ? [] : [`«낡음» 초안 ${staleDraftCount}편`]),
    ];
  }

  private describeResealed({ sceneOrders, draftStems }: StoryStateReseal): string {
    return [
      ...(sceneOrders.length === 0
        ? []
        : [`씬 ${formatSceneOrderRanges(sceneOrders)}의 원장 항목을 다시 봉인했습니다.`]),
      ...(draftStems.length === 0 ? [] : [`초안 ${draftStems.join(', ')}의 «낡음»을 지웠습니다.`]),
    ].join(' ');
  }
}
