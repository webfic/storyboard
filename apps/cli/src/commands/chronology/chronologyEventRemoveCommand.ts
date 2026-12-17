import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { chronologyEditOutcome } from '@/commands/chronology/chronologyEditOutcome';
import { failure } from '@/commands/outcomes';
import type { ChronologyEditResult } from '@storyboard/story-app';

export class ChronologyEventRemoveCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology event remove',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology event remove <id>',
    summary: '연대기에서 사건을 지웁니다 (git 으로 되돌릴 수 있음)',
    examples: ['storyboard chronology event remove post-office'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const id: string | undefined = args.positionals[0];
    if (id === undefined) {
      return failure('지울 사건 id 를 주세요: storyboard chronology event remove <id>');
    }

    const result: ChronologyEditResult = await container.chronology.removeEvent(container.workspaceRoot, id);
    return chronologyEditOutcome(result, `사건 ${id} 를 지웠습니다.`);
  }
}
