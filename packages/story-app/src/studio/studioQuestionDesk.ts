import {
  describeConfirmationItem,
  describeConfirmationOrigin,
  describeSceneAnchor,
  type CharacterCard,
  type ConfirmationQuestion,
  type DraftConfirmationItem,
  type SceneQuestion,
  type SceneQuestionId,
  type StoryUri,
} from '@storyboard/story-format';
import type {
  SceneListItem,
  StudioQuestionAnswer,
  StudioQuestionKind,
  StudioQuestionScope,
  StudioQuestionSet,
  StudioQuestionView,
} from '@storyboard/story-contracts';
import type { CardManager } from '#app/cards/cardManager';
import type {
  ConfirmationReply,
  DraftConfirmationDecision,
  DraftConfirmationDesk,
  PendingDraftConfirmations,
} from '#app/drafts/draftConfirmationDesk';
import { passedQuestionId } from '#app/drafts/draftConfirmationDesk';
import type { DraftManager } from '#app/drafts/draftManager';
import type {
  ChronologyProposalDecision,
  ChronologyProposalDesk,
  DescribedChronologyProposal,
} from '#app/chronology/chronologyProposalDesk';
import type { SceneAnswerResult, SceneQuestionDesk, SceneQuestionLookup } from '#app/scenes/sceneQuestionDesk';

export interface StudioQuestionDeskDependencies {
  readonly sceneQuestions: Pick<SceneQuestionDesk, 'open' | 'answer'>;
  readonly proposals: Pick<ChronologyProposalDesk, 'pending' | 'take' | 'drop'>;
  readonly confirmations: Pick<DraftConfirmationDesk, 'pending' | 'answer' | 'review'>;
  readonly cards: Pick<CardManager, 'listCharacters'>;
  readonly drafts: Pick<DraftManager, 'listScenes'>;
}

export interface StudioQuestionRequest {
  readonly scope: StudioQuestionScope;
  readonly kind: StudioQuestionKind;
  readonly id: string;
  readonly answer: StudioQuestionAnswer;
}

export type StudioQuestionListing =
  | { readonly ok: true; readonly set: StudioQuestionSet }
  | { readonly ok: false; readonly message: string };

export type StudioQuestionAnswerResult =
  | { readonly ok: true; readonly lines: readonly string[]; readonly set: StudioQuestionSet }
  | { readonly ok: false; readonly message: string };

type Settled = { readonly ok: true; readonly lines: readonly string[] } | { readonly ok: false; readonly message: string };
type NameOf = (id: string) => string;

const itemChoices: readonly string[] = ['받는다', '숨은 일로 연대기에 적는다', '버린다'];
const proposalChoices: readonly string[] = ['받는다', '버린다'];
const proposalWriteHints: Readonly<Record<DescribedChronologyProposal['proposal']['kind'], string>> = {
  'day-one': '고쳐 받으려면 1일째가 어떤 날인지 적어 주세요.',
  scene: '고쳐 받으려면 씬의 날을 적어 주세요 («4일째», «7년 전»).',
  event: '고쳐 받으려면 무슨 일인지 적어 주세요. 때와 인물은 받은 뒤 연대기에서 고칩니다.',
};
const sceneQuestionIds: readonly SceneQuestionId[] = ['start', 'appointments'];

function numbered(labels: readonly string[]): StudioQuestionView['choices'] {
  return labels.map((label, index) => ({ number: index + 1, label }));
}

function confirmationView(question: ConfirmationQuestion, nameOf: NameOf): StudioQuestionView {
  if (question.kind === 'motifs') {
    return {
      kind: 'confirmation',
      id: question.id,
      title: '초고가 새로 쓴 소품·상징',
      text: '이어지는 씬에서도 쓸 것을 고르세요. 고르지 않은 것은 다음 씬에 전하지 않습니다.',
      notes: [],
      choices: [],
      picks: { mode: 'keep', items: question.items.map((item) => describeConfirmationItem(item, nameOf)) },
    };
  }

  const { item } = question;
  const basis: string = [
    describeConfirmationOrigin(item.origin),
    ...(item.at === undefined ? [] : [`비트 ${item.at}`]),
    ...(item.when === undefined ? [] : [item.when]),
  ].join(' · ');
  return {
    kind: 'confirmation',
    id: question.id,
    title: '초고가 새로 정한 것',
    text: describeConfirmationItem(item, nameOf),
    notes: [`근거: ${basis}`, '숨은 일은 밝힐 씬 없이 연대기에 적힙니다. 밝힐 씬은 연대기에서 정합니다.'],
    choices: numbered(itemChoices),
    writeHint: '고쳐서 받으려면 직접 써 주세요.',
  };
}

function passedView(passed: readonly DraftConfirmationItem[], nameOf: NameOf): StudioQuestionView {
  return {
    kind: 'confirmation',
    id: passedQuestionId,
    title: '묻지 않고 받은 것',
    text: `비트·카드·연대기에 있던 것이라 묻지 않고 받은 ${passed.length}개입니다. 빼야 할 것을 고르세요.`,
    notes: [],
    choices: [],
    picks: { mode: 'drop', items: passed.map((item) => describeConfirmationItem(item, nameOf)) },
  };
}

function sceneQuestionView(question: SceneQuestion, known: readonly string[]): StudioQuestionView {
  return {
    kind: 'scene',
    id: question.id,
    title: question.id === 'start' ? '씬이 시작하는 때' : '씬 안의 정해진 약속',
    text: question.question,
    notes: known.length === 0 ? [] : [`정해진 것: ${known.join(' · ')}`],
    choices: numbered(question.choices.map(({ label }) => label)),
    writeHint: question.hint,
  };
}

function proposalView(described: DescribedChronologyProposal): StudioQuestionView {
  const { proposal, line } = described;
  const basis: string = [proposal.source, proposal.why].filter((part) => part.length > 0).join(' · ');
  return {
    kind: 'chronology',
    id: proposal.id,
    title: '연대기 제안',
    text: line,
    notes: basis.length === 0 ? [] : [`근거: ${basis}`],
    choices: numbered(proposalChoices),
    writeHint: proposalWriteHints[proposal.kind],
  };
}

function confirmationReply(view: StudioQuestionView | undefined, answer: StudioQuestionAnswer): ConfirmationReply | string {
  if (view === undefined) {
    return '이 씬에 남은 질문이 아닙니다.';
  }
  if (view.picks !== undefined) {
    return answer.kind === 'picks' ? { kind: 'motifs', picks: answer.numbers } : '이 질문은 쓸 것을 고릅니다.';
  }
  if (answer.kind === 'picks') {
    return '이 질문은 하나를 고르거나 직접 씁니다.';
  }
  if (answer.kind === 'written') {
    return { kind: 'take', written: answer.text };
  }
  const replies: readonly ConfirmationReply[] = [{ kind: 'take' }, { kind: 'secret' }, { kind: 'drop' }];
  return replies[answer.number - 1] ?? `고를 수 있는 답은 1에서 ${replies.length}입니다.`;
}

function describeSceneAnswer(answered: Extract<SceneAnswerResult, { ok: true }>): string[] {
  return [
    ...answered.written.map((anchor) => `씬 카드에 적었습니다: ${describeSceneAnchor(anchor)}`),
    ...(answered.hasNoAppointments ? ['약속이 없다고 적어 두었습니다. 다시 묻지 않습니다.'] : []),
  ];
}

function describeProposalDecision(decision: Extract<ChronologyProposalDecision, { ok: true }>): string[] {
  return [
    ...decision.taken.map(({ line }) => `연대기에 받았습니다: ${line}`),
    ...decision.dropped.map(({ line }) => `버렸습니다 (다시 제안하지 않습니다): ${line}`),
    ...decision.failures.map((failure) => `받지 못했습니다: ${failure}`),
  ];
}

function staleStems(scenes: readonly SceneListItem[]): ReadonlySet<string> {
  return new Set(scenes.filter(({ status }) => status === 'stale').map(({ stem }) => stem));
}

export class StudioQuestionDesk {
  public constructor(private readonly dependencies: StudioQuestionDeskDependencies) {}

  public async list(workspaceRoot: StoryUri, scope: StudioQuestionScope): Promise<StudioQuestionListing> {
    if (scope.kind === 'project') {
      const pending: readonly DescribedChronologyProposal[] = await this.dependencies.proposals.pending(workspaceRoot);
      return { ok: true, set: { questions: pending.map(proposalView), notes: [] } };
    }

    const scene: SceneQuestionLookup = await this.dependencies.sceneQuestions.open(workspaceRoot, scope.stem);
    if (!scene.ok) {
      return scene;
    }
    const confirmations: PendingDraftConfirmations | string = await this.dependencies.confirmations.pending(
      workspaceRoot,
      scope.stem,
    );
    const nameOf: NameOf = await this.nameLookup(workspaceRoot);
    const confirming: readonly StudioQuestionView[] =
      typeof confirmations === 'string'
        ? []
        : [
            ...confirmations.questions.map((question) => confirmationView(question, nameOf)),
            ...(confirmations.isReviewed || confirmations.passed.length === 0 ? [] : [passedView(confirmations.passed, nameOf)]),
          ];
    const asked: readonly StudioQuestionView[] = sceneQuestionIds
      .map((id) => scene.view.questions.find((question) => question.id === id))
      .filter((question): question is SceneQuestion => question !== undefined)
      .map((question) => sceneQuestionView(question, scene.view.known));
    return {
      ok: true,
      set: { questions: [...confirming, ...asked], notes: typeof confirmations === 'string' ? [confirmations] : [] },
    };
  }

  public async answer(workspaceRoot: StoryUri, request: StudioQuestionRequest): Promise<StudioQuestionAnswerResult> {
    const settled: Settled = await this.settle(workspaceRoot, request);
    if (!settled.ok) {
      return settled;
    }

    const listed: StudioQuestionListing = await this.list(workspaceRoot, request.scope);
    return listed.ok ? { ok: true, lines: settled.lines, set: listed.set } : listed;
  }

  private async settle(workspaceRoot: StoryUri, request: StudioQuestionRequest): Promise<Settled> {
    const { scope, kind } = request;
    if (kind === 'chronology') {
      return await this.settleProposal(workspaceRoot, request);
    }
    if (scope.kind !== 'scene') {
      return { ok: false, message: '씬의 질문은 씬을 열고 답합니다.' };
    }
    return kind === 'scene'
      ? await this.settleSceneQuestion(workspaceRoot, scope.stem, request)
      : await this.settleConfirmation(workspaceRoot, scope.stem, request);
  }

  private async settleSceneQuestion(workspaceRoot: StoryUri, stem: string, request: StudioQuestionRequest): Promise<Settled> {
    const id: SceneQuestionId | undefined = sceneQuestionIds.find((candidate) => candidate === request.id);
    const { answer } = request;
    if (id === undefined || answer.kind === 'picks') {
      return { ok: false, message: `씬의 질문이 아닙니다: ${request.id}` };
    }

    const answered: SceneAnswerResult = await this.dependencies.sceneQuestions.answer(
      workspaceRoot,
      stem,
      id,
      answer.kind === 'choice' ? { kind: 'choice', index: answer.number } : { kind: 'written', text: answer.text },
    );
    return answered.ok ? { ok: true, lines: describeSceneAnswer(answered) } : answered;
  }

  private async settleConfirmation(workspaceRoot: StoryUri, stem: string, request: StudioQuestionRequest): Promise<Settled> {
    const { confirmations } = this.dependencies;
    if (request.id === passedQuestionId) {
      const decided: DraftConfirmationDecision =
        request.answer.kind === 'picks'
          ? await confirmations.review(workspaceRoot, stem, request.answer.numbers)
          : { ok: false, message: '묻지 않고 받은 것은 뺄 것을 고릅니다.' };
      return decided;
    }

    const listed: StudioQuestionListing = await this.list(workspaceRoot, { kind: 'scene', stem });
    const view: StudioQuestionView | undefined = listed.ok
      ? listed.set.questions.find((question) => question.kind === 'confirmation' && question.id === request.id)
      : undefined;
    const reply: ConfirmationReply | string = confirmationReply(view, request.answer);
    return typeof reply === 'string'
      ? { ok: false, message: reply }
      : await confirmations.answer(workspaceRoot, stem, request.id, reply);
  }

  private async settleProposal(workspaceRoot: StoryUri, request: StudioQuestionRequest): Promise<Settled> {
    const { proposals, drafts } = this.dependencies;
    const { answer } = request;
    if (answer.kind === 'picks' || (answer.kind === 'choice' && answer.number !== 1 && answer.number !== 2)) {
      return { ok: false, message: '제안에는 1(받는다)이나 2(버린다)로 답하거나 직접 씁니다.' };
    }

    const before: ReadonlySet<string> = staleStems(await drafts.listScenes(workspaceRoot));
    const decision: ChronologyProposalDecision =
      answer.kind === 'choice' && answer.number === 2
        ? await proposals.drop(workspaceRoot, [request.id])
        : await proposals.take(workspaceRoot, [request.id], answer.kind === 'written' ? answer.text : undefined);
    if (!decision.ok) {
      return decision;
    }

    const stale: readonly string[] = [...staleStems(await drafts.listScenes(workspaceRoot))].filter((stem) => !before.has(stem));
    return {
      ok: true,
      lines: [
        ...describeProposalDecision(decision),
        ...(stale.length === 0
          ? []
          : [`연대기에서 받는 내용이 바뀌어 초고가 «낡음»이 된 씬: ${stale.join(', ')}. 지금 초고가 맞으면 이야기 상태를 다시 봉인하세요.`]),
      ],
    };
  }

  private async nameLookup(workspaceRoot: StoryUri): Promise<NameOf> {
    const characters: readonly CharacterCard[] = await this.dependencies.cards.listCharacters(workspaceRoot);
    const names: ReadonlyMap<string, string> = new Map(characters.map((character) => [character.id, character.name]));
    return (id: string): string => names.get(id) ?? id;
  }
}
