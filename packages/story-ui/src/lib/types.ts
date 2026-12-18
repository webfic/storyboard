import type {
  NarratorSummary,
  SidebarCardsInitialData,
  SidebarScenesInitialData,
  StudioInitialData,
  StoryboardRequestMethod,
  StudioPendingFollowUp,
} from '@storyboard/story-rpc';
import type {
  StudioValidationVerdict,
  CharacterRosterEntry,
  UsageCacheAmount,
  UsageAmount,
  UsageSummaryByEntity,
  StudioValidationWarning,
  StudioCardFieldChange,
  StudioDraftReplacement,
  StudioValidationState,
  CardCollectProposal,
  EntityKind,
  SceneListItem,
  SidebarCardSummary,
  StudioCardStage,
  StudioChatTurn,
  StudioEntity,
  StudioFollowUpTarget,
  StudioProposalStatus,
  StudioProposalTurn,
  StudioSceneStage,
  StudioSessionSnapshot,
  StudioSessionSummary,
  StudioStage,
  StudioStageCard,
  StudioTarget,
} from '@storyboard/story-contracts';
import type {
  RelationLink,
  SceneGrounding,
  CardType,
  CharacterRole,
  NarratorCard,
  InterviewAnswerInput,
  InterviewAnswerOutcome,
  InterviewClassification,
  InterviewConfirmation,
  InterviewOpening,
  InterviewQuestion,
  InterviewSessionSummary,
} from '@storyboard/story-format';

export type {
  InterviewAnswerInput,
  InterviewAnswerOutcome,
  InterviewClassification,
  InterviewConfirmation,
  InterviewOpening,
  InterviewQuestion,
  InterviewSessionSummary,
  SceneGrounding,
  NarratorSummary,
  CharacterRosterEntry,
  UsageCacheAmount,
  UsageAmount,
  UsageSummaryByEntity,
  StudioValidationWarning,
  StudioCardFieldChange,
  StudioDraftReplacement,
  SidebarCardsInitialData,
  SidebarScenesInitialData,
  StudioInitialData,
  CardType,
  CharacterRole,
  StudioValidationState,
  CardCollectProposal,
  SceneListItem,
  SidebarCardSummary,
  StoryboardRequestMethod,
  StudioCardStage,
  RelationLink,
  StudioChatTurn,
  StudioEntity,
  EntityKind,
  StudioFollowUpTarget,
  StudioPendingFollowUp,
  StudioProposalStatus,
  StudioProposalTurn,
  StudioSceneStage,
  StudioSessionSnapshot,
  StudioSessionSummary,
  StudioStage,
  StudioStageCard,
  StudioTarget,
  StudioValidationVerdict,
};

export type { NarratorCard };



export type StudioReviewState = 'unreviewed' | 'clean' | 'issues';

export type StudioPatch =
  | { readonly target: 'card'; readonly changes: readonly StudioCardFieldChange[] }
  | { readonly target: 'draft'; readonly replacements: readonly StudioDraftReplacement[] };

export type StudioChatStage = 'thinking' | 'looking-up' | 'invoking' | 'validating' | 'idle';

export interface StoryboardEventMessage {
  readonly type: 'event';
  readonly method:
    | 'cards.listChanged'
    | 'scenes.listChanged'
    | 'studio.chat.progress'
    | 'usage.changed'
    | 'novel.progress'
    | 'novel.approval'
    | 'novel.spending'
    | 'novel.finished'
    | 'ai.generateStream.chunk';
  readonly payload: unknown;
}
