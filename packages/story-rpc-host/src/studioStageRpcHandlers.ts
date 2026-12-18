import type { StudioManager } from '@storyboard/story-app';
import type { StudioTarget } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface StudioStageRpcDependencies {
  readonly studio: Pick<StudioManager, 'context'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

export class StudioStageRpc {
  public constructor(private readonly deps: StudioStageRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'studio.stage': this.readStage,
    };
  }

  private readonly readStage = async (
    payload: StoryboardRequestPayload<'studio.stage'>,
  ): Promise<StoryboardResponsePayload<'studio.stage'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (!root || payload.entity === undefined) {
      return {};
    }

    const target: StudioTarget = { kind: 'none', hasSelection: false, entity: payload.entity };
    return { stage: await this.deps.studio.context.readStage(root, target) };
  };
}
