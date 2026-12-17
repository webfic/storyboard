import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagString } from '@/cliArguments';
import { chronologyData, renderChronology, renderChronologyFindings } from '@/commands/chronology/chronologyViews';
import { failure, success } from '@/commands/outcomes';
import type { ChronologyView } from '@storyboard/story-app';
import { ChronologyParseError, type ChronologyRow } from '@storyboard/story-format';

const noChronologyMessage: string = [
  '이 작품에는 연대기가 없습니다. 연대기 없이도 지금처럼 생성합니다.',
  '씬을 날에 놓으려면: storyboard chronology place <씬> <날>   (예: 3, 3일째, 7년 전)',
].join('\n');

export class ChronologyShowCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology show',
    group: '기획',
    usage: 'chronology show [--who <인물>]',
    summary: '작품 연대기를 날 순서로 보여 줍니다 (씬과 씬 밖의 사건, 모델 없이 찾은 어긋남)',
    flags: ['who'],
    examples: ['storyboard chronology show', 'storyboard chronology show --who hana --json'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    let view: ChronologyView;
    try {
      view = await container.chronology.view(container.workspaceRoot);
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return failure(error.message);
      }
      throw error;
    }

    const whoReference: string | undefined = flagString(args.flags, 'who');
    const who: string | undefined = whoReference === undefined ? undefined : view.characterIdOf(whoReference);
    if (whoReference !== undefined && who === undefined) {
      return failure(`인물 카드가 없습니다: ${whoReference}`);
    }

    const rows: readonly ChronologyRow[] =
      who === undefined ? view.table.rows : view.table.rows.filter((row) => row.who.includes(who));
    const unplaced: readonly string[] = view.table.unplaced.map(({ stem }) => stem);
    const text: string = !view.exists
      ? noChronologyMessage
      : [
          renderChronology(view, rows),
          ...(unplaced.length === 0 ? [] : ['', `날에 놓이지 않은 씬: ${unplaced.join(', ')}`]),
          ...(view.findings.length === 0 ? [] : ['', ...renderChronologyFindings(view)]),
        ].join('\n');

    return success(text, chronologyData(view, rows));
  }
}
