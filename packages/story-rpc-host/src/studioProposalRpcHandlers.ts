import type { StudioManager } from '@storyboard/story-app';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { StoryUri } from '@storyboard/story-format';

export interface StudioProposalRpcHandlersDependencies {
  readonly studio: Pick<StudioManager, 'applyProposal'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';

export class StudioProposalRpc {
  public constructor(private readonly deps: StudioProposalRpcHandlersDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'studio.proposal.apply': async (
        payload,
      ): Promise<StoryboardResponsePayload<'studio.proposal.apply'>> => {
        const root: StoryUri | undefined = await this.deps.getProjectRoot();
        if (!root) {
          return { status: 'failed', message: missingProjectMessage };
        }

        return await this.deps.studio.applyProposal(root, payload.entity, payload.turn);
      },
    };
  }
}
