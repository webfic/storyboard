import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean } from '@/cliArguments';
import { chronologyEditOutcome } from '@/commands/chronology/chronologyEditOutcome';
import { failure } from '@/commands/outcomes';
import type { ChronologyEditResult, ChronologyView } from '@storyboard/story-app';
import { describeChronologyDay, type ChronologyScene } from '@storyboard/story-format';

function describePlacement(view: ChronologyView, reference: string): string {
  const id: string | undefined = view.sceneIdOf(reference);
  const placement: ChronologyScene | undefined = view.chronology.scenes.find(({ scene }) => scene === id);
  const name: string = id === undefined ? reference : (view.names.get(id) ?? reference);
  return placement === undefined
    ? `씬 ${name} 를 놓았습니다.`
    : `씬 ${name} 를 ${describeChronologyDay(placement, view.chronology.date)}에 놓았습니다.`;
}

export class ChronologyPlaceCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology place',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology place <씬> <날> [--past]',
    summary: '씬을 연대기의 날에 놓습니다 (3, 3일째, 7년 전). 씬이 시작하는 때는 씬 카드에 둡니다',
    flags: ['past'],
    examples: ['storyboard chronology place 001 1', 'storyboard chronology place 004-letter 7년 전 --past'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const [scene, ...whenWords] = args.positionals;
    if (scene === undefined || whenWords.length === 0) {
      return failure('씬과 날을 주세요: storyboard chronology place <씬> <날>');
    }

    const result: ChronologyEditResult = await container.chronology.placeScene(
      container.workspaceRoot,
      scene,
      whenWords.join(' '),
      flagBoolean(args.flags, 'past'),
    );
    return chronologyEditOutcome(result, result.ok ? describePlacement(result.view, scene) : '');
  }
}
