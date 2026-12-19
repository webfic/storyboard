import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean } from '@/cliArguments';
import { proposalCommandLines, renderProposalRow, viewProposal } from '@/commands/chronology/chronologyProposalViews';
import { failure, success } from '@/commands/outcomes';
import type { ChronologyProposalPreview, ChronologyProposalRun } from '@storyboard/story-app';

type ProposalRun = Extract<ChronologyProposalRun, { ok: true }>;
type ProposalPreview = Extract<ChronologyProposalPreview, { ok: true }>;

const proposalModelCalls: number = 1;

function describePreview(preview: ProposalPreview): string {
  return [
    `--dry-run: 모델을 부르지 않았습니다. 제안을 받으면(storyboard chronology propose) 모델을 ${proposalModelCalls}번 부릅니다.`,
    `읽을 것: 씬 ${preview.scenes}개(날에 놓이지 않은 씬 ${preview.unplacedScenes}개), 인물 카드 ${preview.characters}개, 배경 카드 ${preview.places}개, 연대기의 사건 ${preview.events}개`,
    ...(preview.pending === 0 ? [] : [`앞서 남긴 제안 ${preview.pending}개는 새 제안으로 바뀝니다.`]),
  ].join('\n');
}

const skipReasons: Readonly<Record<ProposalRun['skipped'][number]['reason'], string>> = {
  written: '이미 연대기에 있음',
  dropped: '앞서 버림',
  duplicate: '겹침',
};

function describeRun(run: ProposalRun): string {
  const head: string =
    run.proposals.length === 0
      ? '새로 제안할 것이 없습니다.'
      : `연대기 제안 ${run.proposals.length}개를 남겼습니다. 받기 전에는 연대기에 들어가지 않습니다.`;
  return [
    head,
    ...run.proposals.map(renderProposalRow),
    ...(run.replaced === 0 ? [] : [`앞서 남긴 제안 ${run.replaced}개는 이번 제안으로 바꿨습니다.`]),
    ...(run.skipped.length === 0
      ? []
      : [`뺀 제안 ${run.skipped.length}개: ${run.skipped.map(({ line, reason }) => `${line} (${skipReasons[reason]})`).join('; ')}`]),
    ...(run.unreadable.length === 0 ? [] : [`읽지 못한 제안 ${run.unreadable.length}개: ${run.unreadable.join('; ')}`]),
    ...(run.proposals.length === 0
      ? []
      : ['', ...proposalCommandLines, '씬을 날에 놓거나 사건을 받으면 초고가 있는 씬이 «낡음»으로 보일 수 있습니다.']),
  ].join('\n');
}

export class ChronologyProposeCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology propose',
    writesWorkspace: true,
    readsOnlyWithFlags: ['dry-run'],
    group: '기획',
    usage: 'chronology propose [--dry-run]',
    summary:
      '카드·개요·씬을 읽어 연대기 제안을 받습니다 (모델 호출 1회, --dry-run 은 모델을 부르지 않고 읽을 것만 보여 줌). 작가가 받기 전에는 연대기에 들어가지 않습니다',
    flags: ['dry-run'],
    examples: ['storyboard chronology propose', 'storyboard chronology propose --dry-run --json'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    return flagBoolean(args.flags, 'dry-run') ? this.preview(container) : this.propose(container);
  }

  private async preview(container: CommandContext['container']): Promise<CommandOutcome> {
    const preview: ChronologyProposalPreview = await container.chronology.proposals.preview(container.workspaceRoot);
    if (!preview.ok) {
      return failure(preview.message);
    }

    return success(describePreview(preview), {
      isDryRun: true,
      written: false,
      modelCalls: proposalModelCalls,
      reads: {
        scenes: preview.scenes,
        unplacedScenes: preview.unplacedScenes,
        characters: preview.characters,
        places: preview.places,
        events: preview.events,
      },
      pending: preview.pending,
    });
  }

  private async propose(container: CommandContext['container']): Promise<CommandOutcome> {
    const run: ChronologyProposalRun = await container.chronology.proposals.propose(container.workspaceRoot);
    if (!run.ok) {
      return failure(run.message);
    }

    return success(describeRun(run), {
      proposals: run.proposals.map(viewProposal),
      skipped: run.skipped,
      unreadable: run.unreadable,
      replaced: run.replaced,
      written: true,
    });
  }
}
