import type { StudioChatTurn, StudioEntity } from '@storyboard/story-model';
import type { StoryUri } from '@storyboard/story-format';

export type StudioProposalApplyResult =
  | { readonly status: 'applied'; readonly message: string }
  | { readonly status: 'failed'; readonly message: string };

export interface IStudioProposalApplier {
  apply(
    workspaceRoot: StoryUri,
    entity: StudioEntity,
    turn: StudioChatTurn,
  ): Promise<StudioProposalApplyResult>;
}
