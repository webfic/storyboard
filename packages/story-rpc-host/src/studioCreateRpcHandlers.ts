import type { StudioManager } from '@storyboard/story-app';
import type { StudioCreateResult, StudioEditResult } from '@storyboard/story-app';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { StudioCreatableKind } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface StudioCreateRpcDependencies {
  readonly studio: Pick<StudioManager, 'create'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';

const createdLabels: Readonly<Record<StudioCreatableKind, string>> = {
  character: '인물',
  background: '배경',
  scene: '씬',
};

function describeFill(edit: StudioEditResult): string {
  if (!edit.ok) {
    return `설명을 채우지 못했어요: ${edit.message}`;
  }

  return edit.kind === 'replied' ? edit.message : edit.summary;
}

export class StudioCreateRpc {
  public constructor(private readonly deps: StudioCreateRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'studio.create': this.create,
    };
  }

  private readonly create = async (
    payload: StoryboardRequestPayload<'studio.create'>,
  ): Promise<StoryboardResponsePayload<'studio.create'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    if (!root) {
      return { ok: false, message: missingProjectMessage };
    }

    const created: StudioCreateResult = await this.deps.studio.create({
      workspaceRoot: root,
      ...(payload.kind === undefined ? {} : { kind: payload.kind }),
      description: payload.description,
      shouldPropose: false,
    });
    if (!created.ok) {
      return { ok: false, message: created.message };
    }

    return { ok: true, message: this.describeCreated(created) };
  };

  private describeCreated(created: Extract<StudioCreateResult, { readonly ok: true }>): string {
    return `${createdLabels[created.elementKind]} ${created.key} 를 만들었어요. ${describeFill(created.edit)}`.trim();
  }
}
