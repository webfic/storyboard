import type { RelationListCharacter } from '#model/records/relationRoster';
import type { BibleSubjectKind } from '@storyboard/story-format';
import type { SidebarCardSummary } from '#model/records/sidebarCards';
import type { UsageSummaryByEntity } from '#model/contracts/ai';
import type { SceneListItem } from '#model/records/sceneList';
import type { StudioTarget, StudioSessionSnapshot } from '#model/records/studioChat';

export interface RelationGraphInitialData {
  readonly title: string;
  readonly characters: readonly RelationListCharacter[];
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
