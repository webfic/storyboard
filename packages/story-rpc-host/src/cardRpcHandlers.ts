import type {
  CardManager,
  CardRelationGraph,
  RemoveCardResult,
  RenameCardResult,
} from '@storyboard/story-app';
import type { CardView, CardViewLine, CardViewSection } from '@storyboard/story-contracts';
import type { BibleSubjectKind, CardType, NarratorCard, StoryUri } from '@storyboard/story-format';
import { parseCardIdFromPath } from '@storyboard/story-model';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface CardRpcDependencies {
  readonly cards: Pick<
    CardManager,
    'list' | 'remove' | 'readViewOf' | 'rename' | 'listRelations' | 'listNarrators'
  >;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly parseUri: (text: string) => StoryUri;
}

const listedKindWhenNoneIsGiven: CardType = 'character';
const unreadableCardMessage: string = '지울 카드를 찾을 수 없습니다.';
const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';
const subjectKindOfCardType: Readonly<Record<CardType, BibleSubjectKind>> = {
  character: 'character',
  location: 'background',
};

export class CardRpc {
  public constructor(private readonly deps: CardRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'cards.list': this.list,
      'cards.delete': this.remove,
      'cards.view': this.view,
      'cards.rename': this.rename,
      'cards.relations': this.relations,
      'cards.narrators': this.narrators,
    };
  }

  private readonly list = async (
    payload: StoryboardRequestPayload<'cards.list'>,
  ): Promise<StoryboardResponsePayload<'cards.list'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (!root) {
      return { cards: [] };
    }

    const kind: BibleSubjectKind = subjectKindOfCardType[payload.type ?? listedKindWhenNoneIsGiven];
    return { cards: await this.deps.cards.list(root, kind) };
  };

  private readonly remove = async (
    payload: StoryboardRequestPayload<'cards.delete'>,
  ): Promise<StoryboardResponsePayload<'cards.delete'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    const slug: string | undefined = parseCardIdFromPath(this.deps.parseUri(payload.uri));

    if (!root || slug === undefined) {
      throw new Error(unreadableCardMessage);
    }

    const removed: RemoveCardResult = await this.deps.cards.remove({
      workspaceRoot: root,
      slug,
      shouldForce: false,
    });

    if (!removed.ok) {
      throw new Error(removed.message);
    }

    return {};
  };

  private readonly view = async (
    payload: StoryboardRequestPayload<'cards.view'>,
  ): Promise<StoryboardResponsePayload<'cards.view'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    const view: CardView | undefined =
      root === undefined ? undefined : await this.deps.cards.readViewOf(root, payload.slug);

    if (view === undefined || view.kind === 'scene') {
      return {};
    }

    return {
      view: {
        kind: view.kind,
        slug: view.slug,
        name: view.name,
        facts: [...view.facts],
        sections: view.sections
          .filter((section: CardViewSection): boolean => section.lines.length > 0)
          .map((section: CardViewSection) => ({
            id: section.id,
            label: section.label,
            lines: section.lines.map((line: CardViewLine) => ({ ...line })),
          })),
      },
    };
  };

  private readonly rename = async (
    payload: StoryboardRequestPayload<'cards.rename'>,
  ): Promise<StoryboardResponsePayload<'cards.rename'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (root === undefined) {
      throw new Error(missingProjectMessage);
    }

    const renamed: RenameCardResult = await this.deps.cards.rename({
      workspaceRoot: root,
      category: subjectKindOfCardType[payload.type],
      fromId: payload.fromSlug,
      toId: payload.toSlug,
    });

    if (!renamed.ok) {
      throw new Error(renamed.message);
    }

    return { slug: renamed.toId, rewrittenCount: renamed.rewrittenCount };
  };

  private readonly relations = async (): Promise<StoryboardResponsePayload<'cards.relations'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (root === undefined) {
      return { people: [], relations: [] };
    }

    const graph: CardRelationGraph = await this.deps.cards.listRelations(root);
    return {
      people: graph.people.map((person) => ({ ...person })),
      relations: graph.relations.map((relation) => ({ ...relation })),
    };
  };

  private readonly narrators = async (): Promise<StoryboardResponsePayload<'cards.narrators'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (root === undefined) {
      return { narrators: [] };
    }

    const narrators: ReadonlyMap<string, NarratorCard> = await this.deps.cards.listNarrators(root);
    return {
      narrators: [...narrators.entries()].map(([slug, narrator]: [string, NarratorCard]) => ({
        slug,
        name: narrator.name,
      })),
    };
  };
}
