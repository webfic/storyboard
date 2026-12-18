import type { DraftManager, GenerateDraftResult, RunGate, WorkspaceHoldResult } from '@storyboard/story-app';
import type { StoryUri } from '@storyboard/story-format';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface SceneRpcDependencies {
  readonly drafts: Pick<DraftManager, 'listScenes' | 'generate'>;
  readonly runGate: Pick<RunGate, 'hold'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly parseUri: (text: string) => StoryUri;
}

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';
const draftGenerationLockLabel: string = 'draft generate';
const cancelledMessage: string = '초안 생성을 멈췄습니다.';

export class SceneRpc {
  public constructor(private readonly deps: SceneRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'scenes.list': this.list,
      'scenes.generateDraft': this.generateDraft,
    };
  }

  private readonly list = async (): Promise<StoryboardResponsePayload<'scenes.list'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    return { scenes: root === undefined ? [] : await this.deps.drafts.listScenes(root) };
  };

  private readonly generateDraft = async (
    payload: StoryboardRequestPayload<'scenes.generateDraft'>,
  ): Promise<StoryboardResponsePayload<'scenes.generateDraft'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (!root) {
      throw new Error(missingProjectMessage);
    }

    const sceneUri: StoryUri = this.deps.parseUri(payload.uri);
    const held: WorkspaceHoldResult<GenerateDraftResult> = await this.deps.runGate.hold(
      root,
      draftGenerationLockLabel,
      () => this.deps.drafts.generate({ sceneUri, force: false }),
    );

    if (!held.ok) {
      throw new Error(held.message);
    }

    if (!held.value.ok) {
      throw new Error(held.value.kind === 'failed' ? held.value.message : cancelledMessage);
    }

    return {};
  };
}
