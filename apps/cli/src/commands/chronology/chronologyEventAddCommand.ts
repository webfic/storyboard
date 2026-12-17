import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { chronologyEditOutcome } from '@/commands/chronology/chronologyEditOutcome';
import { chronologyEventFlagNames, readChronologyEventFields } from '@/commands/chronology/chronologyEventFlags';
import { failure } from '@/commands/outcomes';
import type { ChronologyEditResult } from '@storyboard/story-app';

export class ChronologyEventAddCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology event add',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology event add <id> --when <때> --what <글> [--who <인물,…>] [--place <곳>] [--knows <인물,…>] [--learns <인물@씬,…>] [--reveal <씬>] [--tell]',
    summary: '어느 씬에도 없는 사건(이야기 전의 일, 씬 사이의 일)을 연대기에 적습니다',
    flags: chronologyEventFlagNames,
    examples: [
      'storyboard chronology event add letter --when "7년 전" --what "준이 하나에게 온 편지를 숨긴다" --who jun --reveal 004',
      'storyboard chronology event add post-office --when "2일째 아침" --what "준이 우체국에 다녀온다" --who jun',
    ],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const id: string | undefined = args.positionals[0];
    if (id === undefined) {
      return failure('사건 id 를 주세요: storyboard chronology event add <id> --when <때> --what <글>');
    }

    const result: ChronologyEditResult = await container.chronology.addEvent(
      container.workspaceRoot,
      id,
      readChronologyEventFields(args),
    );
    return chronologyEditOutcome(result, `사건 ${id} 를 적었습니다.`);
  }
}
