import type {
  RelationListCharacter,
  SidebarCardSummary,
  UsageSummaryByEntity,
  SceneListItem,
  StudioTarget,
  StudioSessionSnapshot,
} from '@storyboard/story-contracts';
import type { BibleSubjectKind } from '@storyboard/story-format';

export interface RelationGraphInitialData {
  readonly title: string;
  readonly characters: readonly RelationListCharacter[];
  readonly isStoryboardProject: boolean;
}
export interface ChronologyPanelInitialData {
  readonly title: string;
  readonly isStoryboardProject: boolean;
}
export interface SidebarCardsInitialData {
  readonly type: BibleSubjectKind;
  readonly title: string;
  readonly cards: readonly SidebarCardSummary[];
  readonly isStoryboardProject: boolean;
  readonly usage: UsageSummaryByEntity;
}
export interface SidebarScenesInitialData {
  readonly title: string;
  readonly scenes: readonly SceneListItem[];
  readonly isStoryboardProject: boolean;
  readonly usage: UsageSummaryByEntity;
}
export interface StudioInitialData {
  readonly title: string;
  readonly target: StudioTarget;
  readonly session?: StudioSessionSnapshot;
}
