import type { StoryUri } from '#model/format/storyUri';
import type { BibleSubjectKind } from '#model/format/bible';
import type { SidebarCardSummary } from '#model/records/sidebarCards';

export interface ICardSidebarRepository {
  list(workspaceRoot: StoryUri, category: BibleSubjectKind): Promise<SidebarCardSummary[]>;
}
