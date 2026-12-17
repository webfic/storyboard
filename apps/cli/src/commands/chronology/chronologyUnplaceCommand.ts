import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { chronologyEditOutcome } from '@/commands/chronology/chronologyEditOutcome';
import { failure } from '@/commands/outcomes';
import type { ChronologyEditResult } from '@storyboard/story-app';

export class ChronologyUnplaceCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology unplace',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology unplace <씬>',
    summary: '씬을 연대기의 날에서 뺍니다',
    examples: ['storyboard chronology unplace 004-letter'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const scene: string | undefined = args.positionals[0];
    if (scene === undefined) {
      return failure('뺄 씬을 주세요: storyboard chronology unplace <씬>');
    }

    const result: ChronologyEditResult = await container.chronology.unplaceScene(container.workspaceRoot, scene);
    return chronologyEditOutcome(result, `씬 ${scene} 를 연대기의 날에서 뺐습니다.`);
  }
}
