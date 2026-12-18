import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean, flagString } from '@/cliArguments';
import {
  decisionData,
  describeDecision,
  describeNewlyStale,
  readStaleScenes,
  type StaleScenes,
} from '@/commands/chronology/chronologyProposalViews';
import { failure, success } from '@/commands/outcomes';
import type { ChronologyProposalDecision } from '@storyboard/story-app';
import type { ParsedArguments } from '@/cliArguments';

type ProposalSelection = readonly string[] | 'all';

function selectionOf(args: ParsedArguments): ProposalSelection | undefined {
  if (flagBoolean(args.flags, 'all')) {
    return args.positionals.length === 0 ? 'all' : undefined;
  }
  return args.positionals.length === 0 ? undefined : args.positionals;
}

export class ChronologyTakeCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology take',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology take <제안>… | --all [--write <글>]',
    summary: '작가가 고른 연대기 제안을 연대기에 넣습니다 (--write 로 고쳐서 받음). 에이전트의 줄로 들어갑니다',
    flags: ['all', 'write'],
    examples: ['storyboard chronology take scene-002-market', 'storyboard chronology take letter --write "준이 편지를 태운다"'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const selection: ProposalSelection | undefined = selectionOf(args);
    if (selection === undefined) {
      return failure('받을 제안의 id 를 적거나 --all 을 주세요 (둘을 함께 쓰지 않습니다): storyboard chronology take <id>');
    }

    const before: StaleScenes = await readStaleScenes(container);
    const decision: ChronologyProposalDecision = await container.chronology.proposals.take(
      container.workspaceRoot,
      selection,
      flagString(args.flags, 'write'),
    );
    if (!decision.ok) {
      return failure(decision.message);
    }

    const stale: readonly string[] = describeNewlyStale(before, await readStaleScenes(container));
    const text: string = [...describeDecision(decision), ...stale].join('\n');
    return decision.taken.length === 0 ? failure(text, decisionData(decision)) : success(text, decisionData(decision));
  }
}

export class ChronologyDropCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology drop',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology drop <제안>… | --all',
    summary: '연대기 제안을 버립니다. 같은 제안은 다시 하지 않습니다',
    flags: ['all'],
    examples: ['storyboard chronology drop mock-errand', 'storyboard chronology drop --all'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const selection: ProposalSelection | undefined = selectionOf(args);
    if (selection === undefined) {
      return failure('버릴 제안의 id 를 적거나 --all 을 주세요 (둘을 함께 쓰지 않습니다): storyboard chronology drop <id>');
    }

    const decision: ChronologyProposalDecision = await container.chronology.proposals.drop(container.workspaceRoot, selection);
    return decision.ok ? success(describeDecision(decision).join('\n'), decisionData(decision)) : failure(decision.message);
  }
}
