import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagString } from '@/cliArguments';
import { chronologyEditOutcome } from '@/commands/chronology/chronologyEditOutcome';
import { failure } from '@/commands/outcomes';
import type { ChronologyEditResult } from '@storyboard/story-app';

export class ChronologySetCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology set',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology set [--day-one <글>] [--date <YYYY-MM-DD>]',
    summary: '1일째가 어떤 날인지, 날짜를 쓰는 작품이면 그 날짜를 적습니다',
    flags: ['day-one', 'date'],
    examples: ['storyboard chronology set --day-one "하나가 고향역에 내린 날"', 'storyboard chronology set --date 2031-03-02'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const dayOne: string | undefined = flagString(args.flags, 'day-one');
    const date: string | undefined = flagString(args.flags, 'date');
    if (dayOne === undefined && date === undefined) {
      return failure('--day-one 이나 --date 를 주세요.');
    }

    const result: ChronologyEditResult = await container.chronology.setFrame(container.workspaceRoot, {
      ...(dayOne === undefined ? {} : { dayOne }),
      ...(date === undefined ? {} : { date }),
    });
    return chronologyEditOutcome(result, '연대기의 1일째를 적었습니다.');
  }
}
