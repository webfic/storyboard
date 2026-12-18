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
  CardView,
} from '@storyboard/story-contracts';
import type {
  RelationLink,
  SceneGrounding,
  CardType,
  CharacterRole,
  NarratorCard,
  SceneBeat,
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

type CardAttributeValue = string | number | boolean | null;

export interface StoryboardCard {
  readonly type: CardType;
  readonly id: string;
  readonly name: string;
  readonly description?: readonly string[];
  readonly profile?: string;
  readonly role?: CharacterRole;
  readonly aliases?: readonly string[];
  readonly voice?: readonly string[];
  readonly catchphrases?: readonly string[];
  readonly desire?: readonly string[];
  readonly time?: string;
  readonly weather?: string;
  readonly senses?: readonly string[];
  readonly layout?: readonly string[];
  readonly rules?: readonly string[];
  readonly characterIds?: readonly string[];
  readonly attributes?: Record<string, CardAttributeValue>;
  readonly tags?: readonly string[];
  readonly traits?: readonly string[];
  readonly relations?: readonly RelationLink[];
  readonly arc?: string;
}

export interface SceneCard {
  readonly type: 'scene';
  readonly id: string;
  readonly title?: string;
  readonly characters?: readonly string[];
  readonly location?: string;
  readonly narrator?: string;
  readonly thread?: string;
  readonly targetWordCount?: number;
  readonly grounding?: SceneGrounding;
  readonly purpose?: string;
  readonly conflict?: string;
  readonly twist?: string;
  readonly emotionalShift?: string;
  readonly endState?: string;
  readonly foreshadowing?: readonly string[];
  readonly neededCanon?: readonly string[];
  readonly beats?: readonly SceneBeat[];
  readonly summary?: string;
}

export type { NarratorCard };

export type EditorCard = StoryboardCard | SceneCard | NarratorCard;

export type { CardView, CardViewLine, CardViewSection } from '@storyboard/story-contracts';

export interface CardViewerData {
  readonly documentUri: string;
  readonly view?: CardView;
  readonly warnings: readonly string[];
  readonly imageUri?: string;
  readonly error?: string;
}

export type { SidebarRunnableCommand } from '@storyboard/story-rpc';

export type StudioReviewState = 'unreviewed' | 'clean' | 'issues';

export type StudioPatch =
  | { readonly target: 'card'; readonly changes: readonly StudioCardFieldChange[] }
  | { readonly target: 'draft'; readonly replacements: readonly StudioDraftReplacement[] };

export type StudioChatStage = 'thinking' | 'looking-up' | 'invoking' | 'validating' | 'idle';

export interface StoryboardEventMessage {
  readonly type: 'event';
  readonly method:
    | 'cards.changed'
    | 'cards.listChanged'
    | 'scenes.listChanged'
    | 'relations.listChanged'
    | 'chronology.changed'
    | 'studio.targetChanged'
    | 'studio.chat.progress'
    | 'studio.beginCreate'
    | 'studio.openQuestions'
    | 'usage.changed'
    | 'ai.generateStream.chunk';
  readonly payload: unknown;
}

declare global {
  interface Window {
    readonly __STORYBOARD_VIEW__?: string;
    readonly __STORYBOARD_INITIAL_DATA__?: unknown;
    readonly acquireVsCodeApi?: () => {
      readonly postMessage: (message: unknown) => void;
    };
  }
}
