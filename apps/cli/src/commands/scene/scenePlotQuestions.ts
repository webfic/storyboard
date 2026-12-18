import type { ChoiceOption, IPrompter } from '@/adapters/prompter';
import { flagBoolean, flagString } from '@/cliArguments';
import type { CliContainer } from '@/container';
import type { SceneAnswerResult, SceneQuestionLookup, SceneQuestionView } from '@storyboard/story-app';
import {
  describeSceneAnchor,
  sceneQuestionIds,
  type SceneAnswer,
  type SceneQuestion,
  type SceneQuestionId,
} from '@storyboard/story-format';

export interface SceneStepInput {
  readonly question?: SceneQuestionId;
  readonly answer?: SceneAnswer;
  readonly everyDayCard?: string;
  readonly isSkip: boolean;
  readonly isFinish: boolean;
}

export type SceneStepTurn =
  | { readonly kind: 'ask'; readonly stem: string; readonly question: SceneQuestion; readonly view: SceneQuestionView; readonly written: readonly string[] }
  | { readonly kind: 'plot'; readonly written: readonly string[] }
  | { readonly kind: 'failed'; readonly message: string };

type TerminalChoice = { readonly kind: 'choice'; readonly index: number } | { readonly kind: 'write' } | { readonly kind: 'skip' };

const questionLabels: Readonly<Record<SceneQuestionId, string>> = { start: '시작하는 때', appointments: '약속' };
const maxTerminalAttempts: number = 3;

function isQuestionId(value: string): value is SceneQuestionId {
  return sceneQuestionIds.some((id) => id === value);
}

export function readSceneStepInput(flags: Readonly<Record<string, string | boolean>>): SceneStepInput | string {
  const question: string | undefined = flagString(flags, 'question');
  const answerText: string | undefined = flagString(flags, 'answer');
  const written: string | undefined = flagString(flags, 'write');
  const index: number = Number(answerText);
  if (question !== undefined && !isQuestionId(question)) {
    return `--question 은 ${sceneQuestionIds.join(', ')} 가운데 하나입니다: ${question}`;
  }
  if (answerText !== undefined && (!Number.isInteger(index) || index < 1)) {
    return `--answer 는 1부터 세는 번호입니다: ${answerText}`;
  }
  const hasReply: boolean = answerText !== undefined || written !== undefined || flagBoolean(flags, 'skip');
  if (hasReply && question === undefined) {
    return '어느 질문에 답하는지 --question 으로 적어 주세요 (start, appointments).';
  }
  if (!hasReply && question !== undefined) {
    return '--question 에는 --answer <n>, --write "<글>", --skip 가운데 하나를 함께 주세요.';
  }

  const answer: SceneAnswer | undefined =
    answerText !== undefined ? { kind: 'choice', index } : written !== undefined ? { kind: 'written', text: written } : undefined;
  const everyDayCard: string | undefined = flagString(flags, 'every-day');
  return {
    ...(question === undefined ? {} : { question }),
    ...(answer === undefined ? {} : { answer }),
    ...(everyDayCard === undefined ? {} : { everyDayCard }),
    isSkip: flagBoolean(flags, 'skip'),
    isFinish: flagBoolean(flags, 'finish'),
  };
}

function nextQuestion(view: SceneQuestionView, after: SceneQuestionId | undefined): SceneQuestion | undefined {
  const from: number = after === undefined ? 0 : sceneQuestionIds.indexOf(after) + 1;
  return view.questions.find(({ id }) => sceneQuestionIds.indexOf(id) >= from);
}

export async function runSceneQuestionStep(container: CliContainer, stem: string, input: SceneStepInput): Promise<SceneStepTurn> {
  const desk: CliContainer['scenes']['questions'] = container.scenes.questions;
  let written: readonly string[] = [];
  if (input.question !== undefined && input.answer !== undefined && !input.isSkip) {
    const answered: SceneAnswerResult = await desk.answer(
      container.workspaceRoot,
      stem,
      input.question,
      input.answer,
      input.everyDayCard,
    );
    if (!answered.ok) {
      return { kind: 'failed', message: answered.message };
    }
    written = describeWritten(answered);
  }

  const opened: SceneQuestionLookup = await desk.open(container.workspaceRoot, stem);
  if (!opened.ok) {
    return { kind: 'failed', message: opened.message };
  }

  const question: SceneQuestion | undefined = input.isFinish ? undefined : nextQuestion(opened.view, input.question);
  return question === undefined
    ? { kind: 'plot', written }
    : { kind: 'ask', stem: opened.view.stem, question, view: opened.view, written };
}

function describeWritten(answered: Extract<SceneAnswerResult, { ok: true }>): string[] {
  return [
    ...answered.written.map((anchor) => `씬 카드에 적었습니다: ${describeSceneAnchor(anchor)}`),
    ...(answered.hasNoAppointments ? ['약속이 없다고 적어 두었습니다. 다시 묻지 않습니다.'] : []),
    ...(answered.proposedTo === undefined
      ? []
      : [`카드 ${answered.proposedTo} 에 매일의 약속을 제안으로 남겼습니다. 받으려면: storyboard card apply ${answered.proposedTo}`]),
  ];
}

export function viewSceneQuestion(turn: Extract<SceneStepTurn, { kind: 'ask' }>): object {
  const { stem, question, view, written } = turn;
  const command: string = `storyboard scene plot ${stem} --step --json --question ${question.id}`;
  return {
    step: 'question',
    stem,
    written,
    known: view.known,
    remaining: view.questions.length,
    question: {
      id: question.id,
      question: question.question,
      hint: question.hint,
      choices: question.choices.map(({ label }, index) => ({ number: index + 1, label })),
    },
    reply: [
      `${command} --answer <n>`,
      `${command} --write "<글>"`,
      ...(question.id === 'appointments' ? [`${command} --write "<글>" --every-day <카드>`] : []),
      `${command} --skip`,
    ],
  };
}

export function describeSceneQuestion(turn: Extract<SceneStepTurn, { kind: 'ask' }>): string {
  const { question, view, written } = turn;
  return [
    ...written,
    ...(view.known.length === 0 ? [] : [`정해진 것: ${view.known.join(' · ')}`]),
    question.question,
    ...question.choices.map(({ label }, index) => `  ${index + 1}. ${label}`),
    question.hint,
  ].join('\n');
}

export function describeOpenSceneQuestions(view: SceneQuestionView): string[] {
  return view.questions.length === 0
    ? []
    : [
        `[${view.stem}] 답하지 않은 질문: ${view.questions.map(({ id }) => questionLabels[id]).join(', ')}`,
        `  답하려면: storyboard scene plot ${view.stem} --step --json (답을 비트에 넣으려면 다시 뽑을 때 --force)`,
      ];
}

async function chooseInTerminal(prompter: IPrompter, question: SceneQuestion, view: SceneQuestionView): Promise<TerminalChoice | undefined> {
  const options: ChoiceOption<TerminalChoice>[] = [
    ...question.choices.map((choice, index): ChoiceOption<TerminalChoice> => ({ label: choice.label, value: { kind: 'choice', index: index + 1 } })),
    { label: '직접 쓰기', value: { kind: 'write' } },
    { label: '건너뛰기', value: { kind: 'skip' } },
  ];
  return prompter.choose({
    title: question.question,
    details: [...(view.known.length === 0 ? [] : [`정해진 것: ${view.known.join(' · ')}`]), question.hint],
    options,
  });
}

async function askEveryDayCard(prompter: IPrompter): Promise<string | undefined> {
  const card: string | undefined = (
    await prompter.askText({
      title: '매일 그런 약속인가요? 그렇다면 그 일을 둘 카드의 slug 를 적어 주세요 (학교, 가게처럼). 이 씬에만이면 비워 두세요.',
    })
  )?.trim();
  return card === undefined || card.length === 0 ? undefined : card;
}

async function answerInTerminal(prompter: IPrompter, container: CliContainer, stem: string, question: SceneQuestion, view: SceneQuestionView): Promise<void> {
  for (let attempt: number = 0; attempt < maxTerminalAttempts; attempt += 1) {
    const choice: TerminalChoice | undefined = await chooseInTerminal(prompter, question, view);
    const text: string | undefined =
      choice?.kind === 'write' ? (await prompter.askText({ title: question.hint }))?.trim() : undefined;
    const answer: SceneAnswer | undefined =
      choice?.kind === 'choice' ? choice : text === undefined || text.length === 0 ? undefined : { kind: 'written', text };
    if (answer === undefined) {
      return;
    }

    const everyDayCard: string | undefined =
      question.id === 'appointments' && answer.kind === 'written' ? await askEveryDayCard(prompter) : undefined;
    const answered: SceneAnswerResult = await container.scenes.questions.answer(
      container.workspaceRoot,
      stem,
      question.id,
      answer,
      everyDayCard,
    );
    if (answered.ok) {
      describeWritten(answered).forEach((line) => prompter.announce(line));
      return;
    }
    prompter.announce(answered.message);
  }
}

export async function askSceneQuestionsInTerminal(prompter: IPrompter, container: CliContainer, stem: string): Promise<void> {
  const opened: SceneQuestionLookup = await container.scenes.questions.open(container.workspaceRoot, stem);
  if (!opened.ok) {
    return;
  }

  for (const question of opened.view.questions) {
    await answerInTerminal(prompter, container, stem, question, opened.view);
  }
}
