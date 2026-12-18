import type * as vscode from 'vscode';

import type {
  StudioQuestionAnswerResult,
  StudioQuestionDesk,
  StudioQuestionListing,
} from '@storyboard/story-app';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { StoryboardRpcHandlers } from '@/presentation/messaging/bridge';

export interface StudioQuestionRpcDependencies {
  readonly questions: Pick<StudioQuestionDesk, 'list' | 'answer'>;
  readonly getProjectRoot: () => Promise<vscode.Uri | undefined>;
}

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';

export class StudioQuestionRpc {
  public constructor(private readonly deps: StudioQuestionRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'questions.list': this.list,
      'questions.answer': this.answer,
    };
  }

  private readonly list = async (
    payload: StoryboardRequestPayload<'questions.list'>,
  ): Promise<StoryboardResponsePayload<'questions.list'>> => {
    const root: vscode.Uri | undefined = await this.deps.getProjectRoot();
    if (!root) {
      return { ok: false, message: missingProjectMessage, questions: [], notes: [] };
    }

    const listed: StudioQuestionListing = await this.deps.questions.list(root, payload.scope);
    return listed.ok
      ? { ok: true, questions: [...listed.set.questions], notes: [...listed.set.notes] }
      : { ok: false, message: listed.message, questions: [], notes: [] };
  };

  private readonly answer = async (
    payload: StoryboardRequestPayload<'questions.answer'>,
  ): Promise<StoryboardResponsePayload<'questions.answer'>> => {
    const root: vscode.Uri | undefined = await this.deps.getProjectRoot();
    if (!root) {
      return { ok: false, message: missingProjectMessage, lines: [], questions: [], notes: [] };
    }

    const answered: StudioQuestionAnswerResult = await this.deps.questions.answer(root, payload);
    return answered.ok
      ? {
          ok: true,
          lines: [...answered.lines],
          questions: [...answered.set.questions],
          notes: [...answered.set.notes],
        }
      : { ok: false, message: answered.message, lines: [], questions: [], notes: [] };
  };
}
