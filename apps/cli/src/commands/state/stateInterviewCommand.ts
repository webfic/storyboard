import type { ChoiceOption, IPrompter } from '@/adapters/prompter';
import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean, flagString } from '@/cliArguments';
import type { CliContainer } from '@/container';
import { failure, success } from '@/commands/outcomes';
import { resolveSceneStemFrom } from '@/commands/sceneArguments';
import {
  describeConfirmationItem,
  describeConfirmationOrigin,
  motifQuestionId,
  type CharacterCard,
  type ConfirmationQuestion,
  type DraftConfirmationItem,
} from '@storyboard/story-format';
import {
  passedQuestionId,
  type ConfirmationReply,
  type DraftConfirmationDecision,
  type PendingDraftConfirmations,
} from '@storyboard/story-app';

type Flags = Readonly<Record<string, string | boolean>>;

type NameOf = (id: string) => string;

interface InterviewStep {
  readonly question?: string;
  readonly reply?: ConfirmationReply;
  readonly drops?: readonly number[];
  readonly isFinish: boolean;
}

const itemChoices: readonly string[] = ['받는다', '숨은 일로 연대기에 적는다', '버린다'];

const agentGuide: string = [
  '초고가 새로 정한 것은 작가가 하나씩 정합니다. 에이전트는 질문을 하나씩 받아 작가에게 전하고, 작가의 답으로만 답합니다.',
  '  storyboard state interview <씬> --step --json',
].join('\n');

const motifHint: string = '받을 번호를 쉼표로 적어 주세요 (아무것도 받지 않으면 0).';

const passedHint: string = '빼야 할 것이 있으면 번호를 --drop 으로 적고, 모두 두려면 --answer 0 으로 답합니다.';

function readNumbers(text: string): number[] | undefined {
  const numbers: number[] = text.split(',').map((part) => Number(part.trim()));
  return numbers.some((value) => !Number.isInteger(value)) ? undefined : numbers;
}

function readItemReply(flags: Flags, answer: string | undefined): ConfirmationReply | string | undefined {
  const written: string | undefined = flagString(flags, 'write');
  const reveal: string | undefined = flagString(flags, 'reveal');
  const when: string | undefined = flagString(flags, 'when');
  if (answer === '2') {
    return {
      kind: 'secret',
      ...(written === undefined ? {} : { written }),
      ...(reveal === undefined ? {} : { reveal }),
      ...(when === undefined ? {} : { when }),
    };
  }
  if (answer === '3') {
    return { kind: 'drop' };
  }
  if (answer === '1' || (answer === undefined && written !== undefined)) {
    return { kind: 'take', ...(written === undefined ? {} : { written }) };
  }
  return answer === undefined ? undefined : `--answer 는 1(받는다), 2(숨은 일), 3(버린다)입니다: ${answer}`;
}

function readReply(flags: Flags, question: string): Pick<InterviewStep, 'reply' | 'drops'> | string {
  const answer: string | undefined = flagString(flags, 'answer');
  if (flagBoolean(flags, 'skip')) {
    return { reply: { kind: 'skip' } };
  }
  if (question === passedQuestionId) {
    const listed: string | undefined = flagString(flags, 'drop') ?? answer;
    const drops: number[] | undefined = listed === undefined ? undefined : readNumbers(listed);
    return drops === undefined ? passedHint : { drops };
  }
  if (question === motifQuestionId) {
    const picks: number[] | undefined = answer === undefined ? undefined : readNumbers(answer);
    return picks === undefined ? motifHint : { reply: { kind: 'motifs', picks } };
  }
  const reply: ConfirmationReply | string | undefined = readItemReply(flags, answer);
  return reply === undefined
    ? '--question 에는 --answer <n>, --write "<글>", --skip 가운데 하나를 함께 주세요.'
    : typeof reply === 'string'
      ? reply
      : { reply };
}

function readStep(flags: Flags): InterviewStep | string {
  const question: string | undefined = flagString(flags, 'question');
  const isFinish: boolean = flagBoolean(flags, 'finish');
  if (question === undefined) {
    return flagString(flags, 'answer') === undefined ? { isFinish } : '어느 질문에 답하는지 --question <id> 로 적어 주세요.';
  }
  const replied: Pick<InterviewStep, 'reply' | 'drops'> | string = readReply(flags, question);
  return typeof replied === 'string' ? replied : { question, ...replied, isFinish };
}

function numbered(items: readonly DraftConfirmationItem[], nameOf: NameOf): { readonly number: number; readonly line: string }[] {
  return items.map((item, index) => ({ number: index + 1, line: describeConfirmationItem(item, nameOf) }));
}

function questionLines(question: ConfirmationQuestion, nameOf: NameOf): string[] {
  if (question.kind === 'motifs') {
    return [
      `질문 ${question.id}: 초고가 새로 쓴 소품·상징입니다. 이어지는 씬에서도 쓸 것을 고르세요.`,
      ...numbered(question.items, nameOf).map(({ number, line }) => `  ${number}. ${line}`),
      motifHint,
    ];
  }
  const { item } = question;
  return [
    `질문 ${question.id}: ${describeConfirmationItem(item, nameOf)}`,
    `근거: ${describeConfirmationOrigin(item.origin)}${item.at === undefined ? '' : ` · 비트 ${item.at}`}${item.when === undefined ? '' : ` · ${item.when}`}`,
    ...itemChoices.map((label, index) => `  ${index + 1}. ${label}`),
    '고쳐 받으려면 --write "<글>", 숨은 일은 --reveal <밝힐 씬|none> 과 --when <때> 를 함께 줄 수 있습니다.',
  ];
}

function viewQuestion(stem: string, question: ConfirmationQuestion, nameOf: NameOf): object {
  const command: string = `storyboard state interview ${stem} --step --json --question ${question.id}`;
  return question.kind === 'motifs'
    ? { id: question.id, kind: 'motifs', items: numbered(question.items, nameOf), hint: motifHint, reply: [`${command} --answer <n,n>`, `${command} --skip`] }
    : {
        id: question.id,
        kind: 'item',
        item: describeConfirmationItem(question.item, nameOf),
        origin: describeConfirmationOrigin(question.item.origin),
        ...(question.item.at === undefined ? {} : { beat: question.item.at }),
        ...(question.item.when === undefined ? {} : { when: question.item.when }),
        choices: itemChoices.map((label, index) => ({ number: index + 1, label })),
        reply: [`${command} --answer <n>`, `${command} --write "<글>"`, `${command} --answer 2 --reveal <씬|none> --when "<때>"`, `${command} --skip`],
      };
}

function passedLines(pending: PendingDraftConfirmations, nameOf: NameOf): string[] {
  return [
    `그대로 받은 것 ${pending.passed.length}개입니다. 빼야 할 것이 있으면 번호를 적어 주세요.`,
    ...numbered(pending.passed, nameOf).map(({ number, line }) => `  ${number}. ${line}`),
    passedHint,
  ];
}

function viewPassed(stem: string, pending: PendingDraftConfirmations, nameOf: NameOf): object {
  const command: string = `storyboard state interview ${stem} --step --json --question ${passedQuestionId}`;
  return {
    id: passedQuestionId,
    kind: 'passed',
    items: numbered(pending.passed, nameOf),
    hint: passedHint,
    reply: [`${command} --drop <n,n>`, `${command} --answer 0`, `${command} --skip`],
  };
}

async function nameLookup(container: CliContainer): Promise<NameOf> {
  const characters: readonly CharacterCard[] = await container.cards.listCharacters(container.workspaceRoot);
  const names: ReadonlyMap<string, string> = new Map(characters.map((character) => [character.id, character.name]));
  return (id: string): string => names.get(id) ?? id;
}

async function applyStep(container: CliContainer, stem: string, step: InterviewStep): Promise<DraftConfirmationDecision> {
  const desk: CliContainer['draftConfirmations'] = container.draftConfirmations;
  if (step.question === undefined || (step.reply === undefined && step.drops === undefined) || step.reply?.kind === 'skip') {
    return { ok: true, lines: [] };
  }
  return step.drops === undefined || step.question !== passedQuestionId
    ? await desk.answer(container.workspaceRoot, stem, step.question, step.reply ?? { kind: 'skip' })
    : await desk.review(container.workspaceRoot, stem, step.drops);
}

function nextQuestion(
  before: readonly ConfirmationQuestion[],
  after: readonly ConfirmationQuestion[],
  answered: string | undefined,
): ConfirmationQuestion | undefined {
  const index: number = answered === undefined ? -1 : before.findIndex((question) => question.id === answered);
  const later: ReadonlySet<string> = new Set(before.slice(index + 1).map((question) => question.id));
  return after.find((question) => index === -1 || later.has(question.id));
}

async function describeDone(container: CliContainer, pending: PendingDraftConfirmations, written: readonly string[]): Promise<CommandOutcome> {
  const later: string | undefined = (await container.drafts.confirmations.listOpen(container.workspaceRoot)).find(
    (scene) => scene.stem !== pending.scene.stem,
  )?.stem;
  const left: string =
    pending.questions.length === 0
      ? `${pending.scene.stem}: 남은 질문이 없습니다.`
      : `${pending.scene.stem}: 답하지 않은 질문 ${pending.questions.length}개가 남았습니다 (다시 묻기: storyboard state interview ${pending.scene.stem}).`;
  const lines: string[] = [...written, left, ...(later === undefined ? [] : [`다른 씬에도 질문이 남았습니다: storyboard state interview ${later}`])];
  return success(lines.join('\n'), { step: 'done', scene: pending.scene.stem, written, remaining: pending.questions.length });
}

async function runStep(container: CliContainer, stem: string, step: InterviewStep): Promise<CommandOutcome> {
  const before: PendingDraftConfirmations | string = await container.draftConfirmations.pending(container.workspaceRoot, stem);
  const applied: DraftConfirmationDecision = await applyStep(container, stem, step);
  if (!applied.ok) {
    return failure(applied.message);
  }
  const pending: PendingDraftConfirmations | string = await container.draftConfirmations.pending(container.workspaceRoot, stem);
  if (typeof pending === 'string') {
    return failure(pending);
  }

  const nameOf: NameOf = await nameLookup(container);
  const next: ConfirmationQuestion | undefined =
    step.isFinish || typeof before === 'string' ? undefined : nextQuestion(before.questions, pending.questions, step.question);
  const asksPassed: boolean =
    !step.isFinish && next === undefined && !pending.isReviewed && pending.passed.length > 0 && step.question !== passedQuestionId;
  if (next !== undefined) {
    return success([...applied.lines, ...questionLines(next, nameOf)].join('\n'), {
      step: 'question',
      scene: stem,
      written: applied.lines,
      remaining: pending.questions.length,
      question: viewQuestion(stem, next, nameOf),
    });
  }
  if (asksPassed) {
    return success([...applied.lines, ...passedLines(pending, nameOf)].join('\n'), {
      step: 'question',
      scene: stem,
      written: applied.lines,
      remaining: pending.questions.length,
      question: viewPassed(stem, pending, nameOf),
    });
  }
  return await describeDone(container, pending, applied.lines);
}

async function chooseItem(prompter: IPrompter, question: ConfirmationQuestion, nameOf: NameOf): Promise<ConfirmationReply | undefined> {
  const [title, basis] = questionLines(question, nameOf);
  if (question.kind === 'motifs') {
    const typed: string | undefined = await prompter.askText({ title: [title, ...numbered(question.items, nameOf).map(({ number, line }) => `${number}. ${line}`), motifHint].join('\n') });
    const picks: number[] | undefined = typed === undefined ? undefined : readNumbers(typed);
    return picks === undefined ? { kind: 'skip' } : { kind: 'motifs', picks };
  }
  const options: ChoiceOption<'take' | 'write' | 'secret' | 'drop' | 'skip'>[] = [
    { label: '받는다', value: 'take' },
    { label: '고쳐서 받는다', value: 'write' },
    { label: '숨은 일로 연대기에 적는다', value: 'secret' },
    { label: '버린다', value: 'drop' },
    { label: '건너뛴다', value: 'skip' },
  ];
  const choice: 'take' | 'write' | 'secret' | 'drop' | 'skip' | undefined = await prompter.choose({ title: title ?? '', details: basis === undefined ? [] : [basis], options });
  if (choice === 'write') {
    const written: string | undefined = (await prompter.askText({ title: '받을 글을 적어 주세요.' }))?.trim();
    return written === undefined || written.length === 0 ? { kind: 'skip' } : { kind: 'take', written };
  }
  if (choice === 'secret') {
    const reveal: string | undefined = (await prompter.askText({ title: '밝힐 씬을 적어 주세요 (밝히지 않으면 비워 둡니다).' }))?.trim();
    return { kind: 'secret', ...(reveal === undefined || reveal.length === 0 ? {} : { reveal }) };
  }
  return choice === undefined ? undefined : { kind: choice };
}

async function reviewInTerminal(prompter: IPrompter, container: CliContainer, pending: PendingDraftConfirmations, nameOf: NameOf): Promise<void> {
  const typed: string | undefined = (await prompter.askText({ title: passedLines(pending, nameOf).slice(0, -1).concat('뺄 번호를 쉼표로 (모두 두려면 0, 나중에 보려면 비워 둡니다)').join('\n') }))?.trim();
  const drops: number[] | undefined = typed === undefined || typed.length === 0 ? undefined : readNumbers(typed);
  if (drops !== undefined) {
    const result: DraftConfirmationDecision = await container.draftConfirmations.review(container.workspaceRoot, pending.scene.stem, drops);
    (result.ok ? result.lines : [result.message]).forEach((line) => prompter.announce(line));
  }
}

async function runInTerminal(prompter: IPrompter, container: CliContainer, stem: string): Promise<CommandOutcome> {
  const pending: PendingDraftConfirmations | string = await container.draftConfirmations.pending(container.workspaceRoot, stem);
  if (typeof pending === 'string') {
    return failure(pending);
  }
  const nameOf: NameOf = await nameLookup(container);
  for (const question of pending.questions) {
    const reply: ConfirmationReply | undefined = await chooseItem(prompter, question, nameOf);
    if (reply === undefined) {
      break;
    }
    const result: DraftConfirmationDecision = await container.draftConfirmations.answer(container.workspaceRoot, stem, question.id, reply);
    (result.ok ? result.lines : [result.message]).forEach((line) => prompter.announce(line));
  }
  if (!pending.isReviewed && pending.passed.length > 0) {
    await reviewInTerminal(prompter, container, pending, nameOf);
  }

  const after: PendingDraftConfirmations | string = await container.draftConfirmations.pending(container.workspaceRoot, stem);
  return typeof after === 'string' ? failure(after) : await describeDone(container, after, []);
}

async function resolveStem(container: CliContainer, context: CommandContext): Promise<string | undefined> {
  const named: string | undefined = await resolveSceneStemFrom(container, context.args);
  return named ?? (await container.drafts.confirmations.listOpen(container.workspaceRoot))[0]?.stem;
}

export class StateInterviewCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'state interview',
    writesWorkspace: true,
    group: '초안',
    usage: 'state interview [<scene>] [--step --json]',
    summary: '초고가 새로 정한 것을 하나씩 받거나, 숨은 일로 적거나, 버립니다 (연대기가 있는 작품. 에이전트는 --step --json)',
    flags: ['step', 'question', 'answer', 'write', 'skip', 'finish', 'reveal', 'when', 'drop'],
    examples: [
      'storyboard state interview 003-market',
      'storyboard state interview 003-market --step --json',
      'storyboard state interview 003-market --step --json --question c2 --answer 1',
    ],
  };

  public async execute(context: CommandContext): Promise<CommandOutcome> {
    const { container, args } = context;
    const stem: string | undefined = await resolveStem(container, context);
    if (stem === undefined) {
      return success('확인할 것이 남은 씬이 없습니다.', { step: 'done', remaining: 0 });
    }
    if (flagBoolean(args.flags, 'step')) {
      const step: InterviewStep | string = readStep(args.flags);
      if (!flagBoolean(args.flags, 'json')) {
        return failure(`--step 은 --json 과 함께 씁니다: storyboard state interview ${stem} --step --json`);
      }
      return typeof step === 'string' ? failure(step) : await runStep(container, stem, step);
    }

    return container.prompter === undefined ? failure(agentGuide) : await runInTerminal(container.prompter, container, stem);
  }
}
