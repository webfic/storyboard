import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean, flagString } from '@/cliArguments';
import {
  describeNewlyStale,
  readStaleScenes,
  type StaleScene,
  type StaleScenes,
} from '@/commands/chronology/chronologyProposalViews';
import { describeFill } from '@/commands/scene/sceneCreateCommand';
import { failure, success } from '@/commands/outcomes';
import type { EventScenePlan, EventSceneResult } from '@storyboard/story-app';
import { slugify } from '@storyboard/story-format';

function describePlan(plan: EventScenePlan): string[] {
  return [
    `씬으로 만들 사건 ${plan.event.id}: ${plan.what}`,
    `넣을 자리: ${plan.after} 뒤 · ${plan.when}${plan.isPast ? ' (회상)' : ''}`,
    ...(plan.cast.length === 0 ? [] : [`인물: ${plan.cast.join(', ')}`]),
    ...(plan.place === undefined ? [] : [`곳: ${plan.place}`]),
    ...(plan.time === undefined ? [] : [`때: ${plan.time}`]),
    ...(plan.dropped.length === 0 ? [] : ['씬이 되면 연대기에서 함께 빠지는 것:', ...plan.dropped.map((line) => `  ${line}`)]),
  ];
}

function viewPlan(plan: EventScenePlan): object {
  return {
    event: plan.event.id,
    after: plan.after,
    when: plan.when,
    isPast: plan.isPast,
    cast: plan.cast,
    ...(plan.place === undefined ? {} : { place: plan.place }),
    ...(plan.time === undefined ? {} : { time: plan.time }),
    dropped: plan.dropped,
  };
}

function describeHalfDone(result: Extract<EventSceneResult, { readonly ok: false }>): string {
  return result.createdStem === undefined
    ? result.message
    : [
        `${result.createdStem}.card 는 만들었지만 연대기를 고치지 못했습니다: ${result.message}`,
        `  사건을 지우려면 storyboard chronology event remove <사건>, 씬을 날에 놓으려면 storyboard chronology place ${result.createdStem} <날>`,
      ].join('\n');
}

export class ChronologySceneCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'chronology scene',
    writesWorkspace: true,
    group: '기획',
    usage: 'chronology scene <event> [--after <scene>] [--name <slug>] [--dry-run]',
    summary:
      '연대기의 사건을 씬으로 만듭니다. 스튜디오가 씬 카드를 채우고(모델 호출 1회), 사건은 연대기에서 빠지고 씬이 그 날에 놓입니다',
    flags: ['after', 'name', 'dry-run'],
    examples: [
      'storyboard chronology scene post-office --dry-run',
      'storyboard chronology scene letter --after 004 --name letter-hidden',
    ],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const event: string | undefined = args.positionals[0]?.trim() || undefined;
    if (event === undefined) {
      return failure('씬으로 만들 사건을 적어 주세요: storyboard chronology scene <사건 id> (사건은 storyboard chronology show 로 봅니다)');
    }
    const after: string | undefined = flagString(args.flags, 'after');
    const name: string | undefined = flagString(args.flags, 'name');
    const isDryRun: boolean = flagBoolean(args.flags, 'dry-run');
    const before: StaleScenes = isDryRun ? new Map<string, StaleScene>() : await readStaleScenes(container);

    const result: EventSceneResult = await container.chronology.eventScenes.make(container.workspaceRoot, {
      event,
      ...(after === undefined ? {} : { after }),
      ...(name === undefined ? {} : { slug: slugify(name) }),
      isDryRun,
    });
    if (!result.ok) {
      return failure(describeHalfDone(result), result.createdStem === undefined ? {} : { stem: result.createdStem });
    }
    if (result.made === undefined) {
      return success(
        [...describePlan(result.plan), '--dry-run: 아무것도 쓰지 않았습니다. 만들면 스튜디오가 씬 카드를 채웁니다 (모델 호출 1회).'].join('\n'),
        { plan: viewPlan(result.plan), isDryRun: true },
      );
    }

    const stale: readonly string[] = describeNewlyStale(before, await readStaleScenes(container));
    return success(
      [
        `${result.made.created.key}.card 를 만들었습니다.`,
        ...describeFill(result.made.created.edit),
        ...describePlan(result.plan),
        ...(result.made.isBeatWritten ? ['스튜디오가 비트를 채우지 않아, 사건을 씬의 첫 비트로 적었습니다.'] : []),
        `연대기에서 사건 ${result.plan.event.id}를 빼고 씬을 그 날에 놓았습니다.`,
        ...stale,
      ].join('\n'),
      { stem: result.made.created.key, plan: viewPlan(result.plan), isBeatWritten: result.made.isBeatWritten },
    );
  }
}
