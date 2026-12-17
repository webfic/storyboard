import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { chronologyEditOutcome } from '@/commands/chronology/chronologyEditOutcome';
import { chronologyEventFlagNames, readChronologyEventFields } from '@/commands/chronology/chronologyEventFlags';
import { failure } from '@/commands/outcomes';
import type { ChronologyEditResult, ChronologyEventFields } from '@storyboard/story-app';

export class ChronologyEventSetCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology event set',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology event set <id> [--when <때>] [--what <글>] [--who <인물,…>] [--place <곳>] [--knows <인물,…>] [--learns <인물@씬,…>] [--reveal <씬>] [--tell[=false]]',
    summary: '연대기의 사건을 고칩니다 (준 항목만 바꿈)',
    flags: chronologyEventFlagNames,
    examples: ['storyboard chronology event set letter --learns hana@004', 'storyboard chronology event set letter --tell'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const id: string | undefined = args.positionals[0];
    const fields: ChronologyEventFields = readChronologyEventFields(args);
    if (id === undefined || Object.keys(fields).length === 0) {
      return failure('사건 id 와 고칠 항목을 주세요: storyboard chronology event set <id> --what <글>');
    }

    const result: ChronologyEditResult = await container.chronology.changeEvent(container.workspaceRoot, id, fields);
    return chronologyEditOutcome(result, `사건 ${id} 를 고쳤습니다.`);
  }
}
