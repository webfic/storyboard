import type { CardManager, CardReading } from '@storyboard/story-app';
import { type InterviewManager, type InterviewStartResult } from '@storyboard/story-app';
import { parseCardIdFromPath } from '@storyboard/story-model';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { InterviewQuestion, StoryboardCard, StoryUri } from '@storyboard/story-format';
import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface StudioInterviewRpcDependencies {
  readonly interviews: Pick<InterviewManager, 'start' | 'next' | 'answer' | 'confirm' | 'finish'>;
  readonly cards: Pick<CardManager, 'read'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly parseUri: (text: string) => StoryUri;
}

interface InterviewedCard {
  readonly workspaceRoot: StoryUri;
  readonly cardId: string;
  readonly card: StoryboardCard;
}

const missingCardMessage: string = '인터뷰할 카드를 찾을 수 없습니다.';

function sceneStemsOf(payload: { readonly sceneStems?: readonly string[] }): {
  readonly sceneStems?: readonly string[];
} {
  return payload.sceneStems === undefined ? {} : { sceneStems: payload.sceneStems };
}

export class StudioInterviewRpc {
  public constructor(private readonly deps: StudioInterviewRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'interviews.start': this.start,
      'interviews.next': this.next,
      'interviews.answer': this.answer,
      'interviews.confirm': this.confirm,
      'interviews.finish': this.finish,
    };
  }

  private async loadCard(uri: string): Promise<InterviewedCard> {
    const workspaceRoot: StoryUri | undefined = await this.deps.getProjectRoot();
    const slug: string | undefined = parseCardIdFromPath(this.deps.parseUri(uri));
    const reading: CardReading | undefined =
      workspaceRoot === undefined || slug === undefined
        ? undefined
        : await this.deps.cards.read(workspaceRoot, slug);

    if (workspaceRoot === undefined || reading === undefined) {
      throw new Error(missingCardMessage);
    }

    return { workspaceRoot, cardId: reading.card.id, card: reading.card };
  }

  private readonly start = async (
    payload: StoryboardRequestPayload<'interviews.start'>,
  ): Promise<StoryboardResponsePayload<'interviews.start'>> => {
    const started: InterviewStartResult = await this.deps.interviews.start({
      ...(await this.loadCard(payload.uri)),
      ...sceneStemsOf(payload),
      ...(payload.shouldResetAxes === true ? { shouldResetAxes: true } : {}),
    });
    if (!started.ok) {
      throw new Error(started.message);
    }

    return { opening: started.opening };
  };

  private readonly next = async (
    payload: StoryboardRequestPayload<'interviews.next'>,
  ): Promise<StoryboardResponsePayload<'interviews.next'>> => {
    const question: InterviewQuestion | undefined = await this.deps.interviews.next({
      ...(await this.loadCard(payload.uri)),
      sessionId: payload.sessionId,
      ...sceneStemsOf(payload),
      ...(payload.shouldAskKnown === true ? { shouldAskKnown: true } : {}),
    });

    return { question: question ?? null };
  };

  private readonly answer = async (
    payload: StoryboardRequestPayload<'interviews.answer'>,
  ): Promise<StoryboardResponsePayload<'interviews.answer'>> => ({
    outcome: await this.deps.interviews.answer({
      ...(await this.loadCard(payload.uri)),
      sessionId: payload.sessionId,
      ...sceneStemsOf(payload),
      questionId: payload.questionId,
      answer: payload.answer,
    }),
  });

  private readonly confirm = async (
    payload: StoryboardRequestPayload<'interviews.confirm'>,
  ): Promise<StoryboardResponsePayload<'interviews.confirm'>> => {
    await this.deps.interviews.confirm({
      ...(await this.loadCard(payload.uri)),
      sessionId: payload.sessionId,
      ...sceneStemsOf(payload),
      questionId: payload.questionId,
      confirmation: payload.confirmation,
    });

    return {};
  };

  private readonly finish = async (
    payload: StoryboardRequestPayload<'interviews.finish'>,
  ): Promise<StoryboardResponsePayload<'interviews.finish'>> => ({
    summary: await this.deps.interviews.finish({
      ...(await this.loadCard(payload.uri)),
      sessionId: payload.sessionId,
      ...sceneStemsOf(payload),
    }),
  });
}
