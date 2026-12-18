import { type IStudioFollowUpRepository } from '@storyboard/story-app';
import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';
import type { StudioFollowUp } from '@storyboard/story-model';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { StoryUri } from '@storyboard/story-format';

export interface StudioFollowUpRpcHandlersDependencies {
  readonly repository: IStudioFollowUpRepository;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

export class StudioFollowUpRpc {
  public constructor(private readonly deps: StudioFollowUpRpcHandlersDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'studio.followUp.list': async (
        payload,
      ): Promise<StoryboardResponsePayload<'studio.followUp.list'>> => {
        const root: StoryUri | undefined = await this.deps.getProjectRoot();

        if (!root) {
          return { followUps: [] };
        }

        const followUps: readonly StudioFollowUp[] = await this.deps.repository.list(
          root,
          payload.entity,
        );

        return {
          followUps: followUps.map((followUp) => ({
            id: followUp.id,
            origin: followUp.origin,
            reason: followUp.reason,
            instruction: followUp.instruction,
          })),
        };
      },

      'studio.followUp.dismiss': async (
        payload,
      ): Promise<StoryboardResponsePayload<'studio.followUp.dismiss'>> => {
        const root: StoryUri | undefined = await this.deps.getProjectRoot();

        if (root) {
          await this.deps.repository.dismiss(root, payload.id);
        }

        return {};
      },
    };
  }
}
