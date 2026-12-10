import type { CollectDraft } from '#cards/rules/cardCollectBuilder';
import type { CharacterRef, StoryUri } from '@storyboard/story-model';

export interface ICardCollectRepository {
  loadCharacterRoster(workspaceRoot: StoryUri): Promise<readonly CharacterRef[]>;
  loadDrafts(workspaceRoot: StoryUri): Promise<readonly CollectDraft[]>;
}
