import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagString } from '@/cliArguments';
import { chronologyData, renderChronology, renderChronologyFindings } from '@/commands/chronology/chronologyViews';
import { viewProposal } from '@/commands/chronology/chronologyProposalViews';
import { failure, success } from '@/commands/outcomes';
import { type ChronologyRow, type ChronologyView, type DescribedChronologyProposal } from '@storyboard/story-app';
import { ChronologyParseError } from '@storyboard/story-format';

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
    const pending: readonly DescribedChronologyProposal[] = await container.chronology.proposals.pending(container.workspaceRoot);
    const text: string = [
      ...(!view.exists
        ? [noChronologyMessage]
        : [
            renderChronology(view, rows),
            ...(unplaced.length === 0 ? [] : ['', `날에 놓이지 않은 씬: ${unplaced.join(', ')}`]),
            ...(view.findings.length === 0 ? [] : ['', ...renderChronologyFindings(view)]),
          ]),
      ...(pending.length === 0
        ? []
        : ['', `받지 않은 연대기 제안 ${pending.length}개 (하나씩 정하기: storyboard chronology interview). 다른 기기로 넘어가지 않습니다.`]),
    ].join('\n');

    return success(text, { ...chronologyData(view, rows), proposals: pending.map(viewProposal) });
  }
}
