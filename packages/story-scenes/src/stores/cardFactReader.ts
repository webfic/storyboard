import { projectCardFacts } from '#scenes/rules/cardFacts';
import type {
  CardRoster,
  ICardFactReader,
  ICardRepository,
  ISceneRepository,
  SceneRoster,
} from '@storyboard/story-model';
import type {
  StoryBible,
  StoryUri,
} from '@storyboard/story-format';

export interface CardFactReaderDependencies {
  readonly cards: ICardRepository;
  readonly scenes: ISceneRepository;
}

export class CardFactReader implements ICardFactReader {
  public constructor(private readonly dependencies: CardFactReaderDependencies) {}

  public async readFacts(workspaceRoot: StoryUri): Promise<StoryBible> {
    const cards: CardRoster = await this.dependencies.cards.loadRoster(workspaceRoot);
    const scenes: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const orderBySceneId: ReadonlyMap<string, number> = new Map(
      scenes.entries.map((entry) => [entry.content.header.id, entry.file.order]),
    );

    return projectCardFacts(
      cards.bundles.map((bundle) => ({
        kind: bundle.kind,
        slug: bundle.header.slug,
        statements: bundle.statements,
      })),
      {
        sceneOrderOf: (sceneId) => orderBySceneId.get(sceneId),
        characterSlugOf: (characterId) => cards.lookup.slugOf(characterId),
      },
    );
  }

  public async readFactLines(workspaceRoot: StoryUri): Promise<string[]> {
    const facts: StoryBible = await this.readFacts(workspaceRoot);
    return facts.facts.map((fact) => `${fact.subject.id} — ${fact.key}: ${fact.value}`);
  }

  public async readStoryTimeline(workspaceRoot: StoryUri): Promise<ReadonlyMap<number, number>> {
    const scenes: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);

    return new Map(
      scenes.entries.flatMap((entry): [number, number][] =>
        entry.entry?.storyTime === undefined ? [] : [[entry.file.order, entry.entry.storyTime]],
      ),
    );
  }
}
