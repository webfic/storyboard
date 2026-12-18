import type { WorkspaceManager } from '@storyboard/story-app';
import type { ProjectSetting, StoryUri } from '@storyboard/story-format';
import { buildCompositionPreset, type CompositionPreset } from '@storyboard/story-model';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface WorkspaceRpcDependencies {
  readonly workspace: Pick<WorkspaceManager, 'create'>;
  readonly getNewWorkFolder: () => StoryUri | undefined;
  readonly onWorkCreated: () => void;
}

type WorkspaceCreatePayload = StoryboardRequestPayload<'workspace.create'>;

const missingFolderMessage: string = '새 작품을 만들 폴더가 열려 있지 않습니다. «파일 › 새 작품…»으로 폴더를 고르세요.';

export class WorkspaceRpc {
  public constructor(private readonly deps: WorkspaceRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'workspace.create': this.create,
    };
  }

  private readonly create = async (
    payload: WorkspaceCreatePayload,
  ): Promise<StoryboardResponsePayload<'workspace.create'>> => {
    const folder: StoryUri | undefined = this.deps.getNewWorkFolder();

    if (folder === undefined) {
      throw new Error(missingFolderMessage);
    }

    const preset: CompositionPreset | undefined =
      payload.composition === undefined
        ? undefined
        : buildCompositionPreset({
            composition: payload.composition,
            ...(payload.pov === undefined ? {} : { pov: payload.pov }),
          });
    const { project } = await this.deps.workspace.create({
      workspaceRoot: folder,
      name: payload.name,
      setting: this.settingOf(payload, preset),
      narratorCards: preset?.narratorCards ?? [],
    });

    this.deps.onWorkCreated();
    return { name: project.name };
  };

  private settingOf(payload: WorkspaceCreatePayload, preset: CompositionPreset | undefined): ProjectSetting {
    return {
      tags: [],
      prohibitions: [],
      styleConstraints: [],
      qualityCriteria: [],
      ...(payload.genre === undefined ? {} : { genre: payload.genre }),
      ...(payload.audience === undefined ? {} : { audience: payload.audience }),
      ...(payload.pov === undefined ? {} : { pov: payload.pov }),
      ...(payload.targetWordCount === undefined ? {} : { targetWordCount: payload.targetWordCount }),
      ...(payload.concept === undefined ? {} : { concept: payload.concept }),
      ...(preset?.setting ?? {}),
    };
  }
}
