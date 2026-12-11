import {
  characterCardPath,
  getStoryboardProjectPaths,
} from '@storyboard/story-model';
import {
  isCharacterRole,
  parseDraft,
  readDraftFile,
  type CharacterRef,
  type Draft,
  type StoryUri,
} from '@storyboard/story-format';
import type {
  CharacterRosterEntry,
  RelationListCharacter,
} from '@storyboard/story-contracts';
import type { CollectDraft } from '#cards/rules/cardCollectBuilder';
import type { ICardCollectRepository } from '#cards/ports/cardRepositories';
import { WorkspaceFiles } from '@storyboard/story-host';
import type { IFileSystem } from '@storyboard/story-host';
import type { WorkspaceCards } from '#cards/stores/workspaceCards';

export class CardCollectRepository implements ICardCollectRepository {
  public constructor(
    private readonly fileSystem: IFileSystem,
    private readonly cards: WorkspaceCards,
  ) {}

  public async loadCharacterRoster(workspaceRoot: StoryUri): Promise<readonly CharacterRef[]> {
    const characters: RelationListCharacter[] = await this.listRelationCharacters(workspaceRoot);

    return characters.map(
      (character): CharacterRosterEntry => ({
        id: character.id,
        name: character.name,
        ...(character.role !== undefined && isCharacterRole(character.role)
          ? { role: character.role }
          : {}),
      }),
    );
  }

  public async listRelationCharacters(workspaceRoot: StoryUri): Promise<RelationListCharacter[]> {
    const characters: RelationListCharacter[] = (
      await this.cards.loadRoster(workspaceRoot, ['character'])
    ).characters.map((card) => ({
      id: card.id,
      name: card.name,
      ...(card.role === undefined ? {} : { role: card.role }),
      uri: characterCardPath(workspaceRoot, card.id).toString(),
      relations: (card.relations ?? []).map((relation) => ({
        target: relation.target,
        type: relation.type,
      })),
    }));

    return characters.sort((left, right) => left.name.localeCompare(right.name, 'ko'));
  }

  public async loadDrafts(workspaceRoot: StoryUri): Promise<readonly CollectDraft[]> {
    const { draftDirectory } = getStoryboardProjectPaths(workspaceRoot);

    return await new WorkspaceFiles(this.fileSystem).readAll(draftDirectory, {
      isEligible: (name) => name.endsWith('.md'),
      read: async (uri): Promise<CollectDraft> => {
        const draft: Draft = parseDraft(await readDraftFile(uri, this.fileSystem));
        return { body: draft.body, sceneStem: draft.sceneStem };
      },
    });
  }
}
