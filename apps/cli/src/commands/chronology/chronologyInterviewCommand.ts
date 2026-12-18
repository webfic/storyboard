import type { ChoiceOption, IPrompter } from '@/adapters/prompter';
import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean, flagString } from '@/cliArguments';
import type { CliContainer } from '@/container';
import {
  basisOf,
  describeDecision,
  describeNewlyStale,
  readStaleScenes,
  type StaleScenes,
} from '@/commands/chronology/chronologyProposalViews';
import { failure, success } from '@/commands/outcomes';
import type { ChronologyProposalDecision, DescribedChronologyProposal } from '@storyboard/story-app';

type ProposalKind = DescribedChronologyProposal['proposal']['kind'];

type ProposalReply = { readonly kind: 'take'; readonly written?: string } | { readonly kind: 'drop' } | { readonly kind: 'skip' };

interface ProposalStepInput {
  readonly question?: string;
  readonly reply?: ProposalReply;
  readonly isFinish: boolean;
}

type ReplyResult = { readonly ok: true; readonly lines: readonly string[] } | { readonly ok: false; readonly message: string };

const choiceLabels: readonly string[] = ['받는다', '버린다'];

const writeHints: Readonly<Record<ProposalKind, string>> = {
  'day-one': '고쳐 받으려면 1일째가 어떤 날인지 적어 주세요.',
  scene: '고쳐 받으려면 씬의 날을 적어 주세요 («4일째», «7년 전»).',
  event: '고쳐 받으려면 무슨 일인지 적어 주세요. 때와 인물은 받은 뒤 storyboard chronology event set 으로 고칩니다.',
};

const agentGuide: string = [
  '연대기 제안은 작가가 하나씩 정합니다. 에이전트는 질문을 하나씩 받아 작가에게 전하고, 작가의 답으로만 답합니다.',
  '  storyboard chronology interview --step --json',
].join('\n');

function readReply(flags: Readonly<Record<string, string | boolean>>): ProposalReply | string | undefined {
  const answer: string | undefined = flagString(flags, 'answer');
  const written: string | undefined = flagString(flags, 'write');
  if (answer !== undefined && answer !== '1' && answer !== '2') {
    return `--answer 는 1(받는다)이나 2(버린다)입니다: ${answer}`;
  }
  if (written !== undefined) {
    return { kind: 'take', written };
  }
  if (answer !== undefined) {
    return answer === '1' ? { kind: 'take' } : { kind: 'drop' };
  }
  return flagBoolean(flags, 'skip') ? { kind: 'skip' } : undefined;
}

function readStepInput(flags: Readonly<Record<string, string | boolean>>): ProposalStepInput | string {
  const question: string | undefined = flagString(flags, 'question');
  const reply: ProposalReply | string | undefined = readReply(flags);
  if (typeof reply === 'string') {
    return reply;
  }
  if (reply !== undefined && question === undefined) {
    return '어느 제안에 답하는지 --question <id> 로 적어 주세요.';
  }
  if (reply === undefined && question !== undefined) {
    return '--question 에는 --answer <n>, --write "<글>", --skip 가운데 하나를 함께 주세요.';
  }

  return {
    ...(question === undefined ? {} : { question }),
    ...(reply === undefined ? {} : { reply }),
    isFinish: flagBoolean(flags, 'finish'),
  };
}

async function applyReply(container: CliContainer, id: string, reply: ProposalReply): Promise<ReplyResult> {
  if (reply.kind === 'skip') {
    return { ok: true, lines: [] };
  }

  const desk: CliContainer['chronology']['proposals'] = container.chronology.proposals;
  const before: StaleScenes = await readStaleScenes(container);
  const decision: ChronologyProposalDecision =
    reply.kind === 'drop'
      ? await desk.drop(container.workspaceRoot, [id])
      : await desk.take(container.workspaceRoot, [id], reply.written);
  if (!decision.ok) {
    return decision;
  }

  const lines: readonly string[] = describeDecision({ ...decision, remaining: 0 });
  return { ok: true, lines: [...lines, ...describeNewlyStale(before, await readStaleScenes(container))] };
}

function nextProposal(
  before: readonly DescribedChronologyProposal[],
  after: readonly DescribedChronologyProposal[],
  answered: string | undefined,
): DescribedChronologyProposal | undefined {
  const index: number = answered === undefined ? -1 : before.findIndex(({ proposal }) => proposal.id === answered);
  const later: ReadonlySet<string> = new Set(before.slice(index + 1).map(({ proposal }) => proposal.id));
  return after.find(({ proposal }) => index === -1 || later.has(proposal.id));
}

function viewQuestion(described: DescribedChronologyProposal, remaining: number, written: readonly string[]): object {
  const { proposal, line } = described;
  const command: string = `storyboard chronology interview --step --json --question ${proposal.id}`;
  return {
    step: 'question',
    written,
    remaining,
    question: {
      id: proposal.id,
      kind: proposal.kind,
      proposal: line,
      basis: basisOf(described),
      choices: choiceLabels.map((label, index) => ({ number: index + 1, label })),
      hint: writeHints[proposal.kind],
    },
    reply: [`${command} --answer <n>`, `${command} --write "<글>"`, `${command} --skip`],
  };
}

function describeQuestion(described: DescribedChronologyProposal, written: readonly string[]): string {
  const basis: string = basisOf(described);
  return [
    ...written,
    `제안 ${described.proposal.id}: ${described.line}`,
    ...(basis.length === 0 ? [] : [`근거: ${basis}`]),
    ...choiceLabels.map((label, index) => `  ${index + 1}. ${label}`),
    writeHints[described.proposal.kind],
  ].join('\n');
}

async function runStep(container: CliContainer, input: ProposalStepInput): Promise<CommandOutcome> {
  const before: readonly DescribedChronologyProposal[] = await container.chronology.proposals.pending(container.workspaceRoot);
  const replied: ReplyResult =
    input.question === undefined || input.reply === undefined
      ? { ok: true, lines: [] }
      : await applyReply(container, input.question, input.reply);
  if (!replied.ok) {
    return failure(replied.message);
  }

  const pending: readonly DescribedChronologyProposal[] = await container.chronology.proposals.pending(container.workspaceRoot);
  const next: DescribedChronologyProposal | undefined = input.isFinish
    ? undefined
    : nextProposal(before, pending, input.question);
  if (next === undefined) {
    const left: string = pending.length === 0 ? '남은 제안이 없습니다.' : `답하지 않은 제안 ${pending.length}개가 남았습니다 (다시 묻기: storyboard chronology interview).`;
    return success([...replied.lines, left].join('\n'), { step: 'done', written: replied.lines, remaining: pending.length });
  }

  return success(describeQuestion(next, replied.lines), viewQuestion(next, pending.length, replied.lines));
}

async function chooseInTerminal(prompter: IPrompter, described: DescribedChronologyProposal): Promise<ProposalReply | undefined> {
  const basis: string = basisOf(described);
  const options: ChoiceOption<'take' | 'write' | 'drop' | 'skip'>[] = [
    { label: '받는다', value: 'take' },
    { label: '고쳐서 받는다', value: 'write' },
    { label: '버린다', value: 'drop' },
    { label: '건너뛴다', value: 'skip' },
  ];
  const choice: 'take' | 'write' | 'drop' | 'skip' | undefined = await prompter.choose({
    title: described.line,
    details: basis.length === 0 ? [] : [`근거: ${basis}`],
    options,
  });
  if (choice !== 'write') {
    return choice === undefined ? undefined : choice === 'take' ? { kind: 'take' } : { kind: choice };
  }

  const written: string | undefined = (await prompter.askText({ title: writeHints[described.proposal.kind] }))?.trim();
  return written === undefined || written.length === 0 ? { kind: 'skip' } : { kind: 'take', written };
}

async function runInTerminal(prompter: IPrompter, container: CliContainer): Promise<CommandOutcome> {
  const pending: readonly DescribedChronologyProposal[] = await container.chronology.proposals.pending(container.workspaceRoot);
  for (const described of pending) {
    const reply: ProposalReply | undefined = await chooseInTerminal(prompter, described);
    if (reply === undefined) {
      break;
    }
    const result: ReplyResult = await applyReply(container, described.proposal.id, reply);
    (result.ok ? result.lines : [result.message]).forEach((line) => prompter.announce(line));
  }

  const left: number = (await container.chronology.proposals.pending(container.workspaceRoot)).length;
  return success(left === 0 ? '남은 제안이 없습니다.' : `답하지 않은 제안 ${left}개가 남았습니다.`, { remaining: left });
}

export class ChronologyInterviewCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology interview',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology interview [--step --json [--question <id> --answer <n> | --write <text> | --skip] | --finish]',
    summary: '연대기 제안을 하나씩 받거나 버립니다 (에이전트는 --step --json 으로 하나씩 받아 작가에게 묻습니다)',
    flags: ['step', 'question', 'answer', 'write', 'skip', 'finish'],
    examples: [
      'storyboard chronology interview',
      'storyboard chronology interview --step --json',
      'storyboard chronology interview --step --json --question scene-002-market --answer 1',
    ],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    if (flagBoolean(args.flags, 'step')) {
      const input: ProposalStepInput | string = readStepInput(args.flags);
      if (!flagBoolean(args.flags, 'json')) {
        return failure('--step 은 --json 과 함께 씁니다: storyboard chronology interview --step --json');
      }
      return typeof input === 'string' ? failure(input) : await runStep(container, input);
    }

    return container.prompter === undefined ? failure(agentGuide) : await runInTerminal(container.prompter, container);
  }
}
