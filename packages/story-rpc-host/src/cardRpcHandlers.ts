import type { CardManager, RemoveCardResult } from '@storyboard/story-app';
import type { BibleSubjectKind, CardType, StoryUri } from '@storyboard/story-format';
import { parseCardIdFromPath } from '@storyboard/story-model';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface CardRpcDependencies {
  readonly cards: Pick<CardManager, 'list' | 'remove'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly parseUri: (text: string) => StoryUri;
}

const listedKindWhenNoneIsGiven: CardType = 'character';
const unreadableCardMessage: string = '지울 카드를 찾을 수 없습니다.';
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
}
