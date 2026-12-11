import type { StoryUri, BibleSubjectKind } from '@storyboard/story-format';
import type { SidebarCardSummary } from '#model/records/sidebarCards';

export interface ICardSidebarRepository {
  list(workspaceRoot: StoryUri, category: BibleSubjectKind): Promise<SidebarCardSummary[]>;
}
