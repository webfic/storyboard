import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean } from '@/cliArguments';
import { failure, success } from '@/commands/outcomes';
import { describeBeatTimeValue, hasReadablePoint } from '@/commands/scene/beatTimeViews';
import { guessAsideFromNote, type BeatAside } from '@storyboard/story-format';
import type { ProjectUpgradePlan, ProjectUpgradeReading, SceneTimeUpgrade } from '@storyboard/story-app';

function describeScene({ stem, times }: SceneTimeUpgrade): string[] {
  return [
    stem,
    ...times.map(({ beat, before, after }) =>
      hasReadablePoint(after)
        ? `  비트 ${beat}: «${before}» → ${describeBeatTimeValue(after)}`
        : `  비트 ${beat}: «${before}» → 시각으로 읽지 못해 덧말로 남깁니다 (${after.day}일째)`,
    ),
  ];
}

function describeUnmarkedAsides({ stem, times }: SceneTimeUpgrade): string[] {
  return times.flatMap(({ beat, after }) => {
    const aside: BeatAside | undefined = guessAsideFromNote(after);
    return aside === undefined ? [] : [`  storyboard scene set ${stem} --beat ${beat} --aside ${aside}`];
  });
}

function describePlan({ from, to, scenes }: ProjectUpgradePlan): string[] {
  const timeCount: number = scenes.reduce((count, { times }) => count + times.length, 0);
  const asides: string[] = scenes.flatMap(describeUnmarkedAsides);
  const changedPrompts: string[] = scenes.filter(({ hasNewPromptText }) => hasNewPromptText).map(({ stem }) => stem);

  return [
    `작품 형식 ${from} → ${to}`,
    ...(timeCount === 0
      ? ['비트에 시각이 적힌 씬이 없어 project.json 의 형식 버전만 바꿉니다.']
      : [`씬 ${scenes.length}개의 비트 시각 ${timeCount}개를 값으로 바꿉니다.`, '', ...scenes.flatMap(describeScene)]),
    ...(asides.length === 0
      ? []
      : [
          '',
          '회상이나 같은 때 다른 곳으로 읽히는 비트가 있습니다. 바꾼 뒤에 맞는 것만 표시하세요.',
          ...asides,
        ]),
    ...(changedPrompts.length === 0
      ? []
      : [
          '',
          `시각을 적는 말이 달라지는 씬: ${changedPrompts.join(', ')}`,
          '  이 씬에 초안이 있으면 «낡음»으로 보입니다. 초안이 맞으면 storyboard state reseal 로 다시 봉인하세요.',
        ]),
  ];
}

export class ProjectUpgradeCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'project upgrade',
    opensAnyFormat: true,
    writesWorkspace: true,
    readsOnlyWithFlags: ['dry-run'],
    group: '기획',
    usage: 'project upgrade [--dry-run] [--yes]',
    summary: '앞 형식(2.0.0)의 작품을 지금 형식으로 바꿉니다 (바뀔 시각을 보여 주고, 확인한 뒤에만 씁니다)',
    flags: ['dry-run', 'yes'],
    examples: ['storyboard project upgrade', 'storyboard project upgrade --yes'],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const reading: ProjectUpgradeReading = await container.workspace.planUpgrade(container.workspaceRoot);
    if (reading.kind === 'refused') {
      return failure(reading.message);
    }
    if (reading.kind === 'current') {
      return success(`이미 ${reading.version} 형식입니다. 바꿀 것이 없습니다.`, { version: reading.version, upgraded: false });
    }

    const { plan } = reading;
    const planLines: string[] = describePlan(plan);
    if (flagBoolean(args.flags, 'dry-run')) {
      return success([...planLines, '', '--dry-run 이라 바꾸지 않았습니다.'].join('\n'), { plan, upgraded: false });
    }

    const isConfirmed: boolean = flagBoolean(args.flags, 'yes');
    if (!isConfirmed && container.prompter === undefined) {
      return success(
        [...planLines, '', '아직 바꾸지 않았습니다. 이대로 바꾸려면 storyboard project upgrade --yes'].join('\n'),
        { plan, upgraded: false },
      );
    }

    const isApproved: boolean =
      isConfirmed ||
      (await container.prompter?.choose({
        title: '이대로 작품 형식을 바꿀까요?',
        details: planLines,
        options: [
          { label: '바꿈', value: true },
          { label: '취소', value: false },
        ],
      })) === true;
    if (!isApproved) {
      return { ok: false, message: '취소했습니다. 아무것도 바꾸지 않았습니다.', data: { plan }, stop: 'cancelled' };
    }

    const applied: ProjectUpgradeReading = await container.workspace.applyUpgrade(container.workspaceRoot);
    return applied.kind === 'refused'
      ? failure(applied.message)
      : success([...(isConfirmed ? [...planLines, ''] : []), `${plan.to} 형식으로 바꿨습니다.`].join('\n'), { plan, upgraded: true });
  }
}
