import type { StoryUri, BibleSubjectKind } from '@storyboard/story-format';
import type { SidebarCardSummary } from '@storyboard/story-contracts';

export interface ICardSidebarRepository {
  list(workspaceRoot: StoryUri, category: BibleSubjectKind): Promise<SidebarCardSummary[]>;
}
