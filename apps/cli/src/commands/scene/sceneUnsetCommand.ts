import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { sceneBeatFields, sceneUnsetFields, type SceneBeatField, type SceneUnsetField } from '@/commands/catalog';
import { flagBoolean, flagString } from '@/cliArguments';
import { viewSceneBeat } from '@/commands/scene/sceneBeatViews';
import { failure, success } from '@/commands/outcomes';
import { sceneStemFrom } from '@/commands/sceneArguments';
import { readBeatNumber, type BeatNumberReading } from '@/commands/scene/sceneBeatInput';
import type {
  EditSceneBeatResult,
  SceneAnchorRemoval,
  SceneTargetLengthScenes,
  SetSceneTargetLengthResult,
} from '@storyboard/story-app';

export class SceneUnsetCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'scene unset',
    writesWorkspace: true,
    group: '씬',
    usage: `scene unset <씬> | --all <${sceneUnsetFields.join('|')}>  /  scene unset <씬> --beat <n> <${sceneBeatFields.join('|')}>`,
    summary:
      '씬 카드의 목표 분량을 지우거나(본문의 [목표 분량]이나 씬 개요 길이로 정한 값이 쓰입니다), 시작과 약속(anchors)을 지워 scene plot 이 다시 묻게 하거나, --beat 로 비트 하나의 항목을 지웁니다',
    flags: ['all', 'beat', 'offscreen'],
    examples: [
      'storyboard scene unset 001-first-meeting target-words',
      'storyboard scene unset --all target-words',
      'storyboard scene unset 001-first-meeting anchors',
      'storyboard scene unset 001-first-meeting --beat 12 break',
      'storyboard scene unset 001-first-meeting --beat 7 offscreen --offscreen jun',
    ],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const beat: BeatNumberReading = readBeatNumber(args);
    if (beat === undefined) {
      return await this.unsetTargetLength({ container, args });
    }
    if ('problem' in beat) {
      return failure(beat.problem);
    }

    return await this.unsetBeatField({ container, args }, beat.beatNumber);
  }

  private async unsetBeatField({ container, args }: CommandContext, beatNumber: number): Promise<CommandOutcome> {
    const stem: string | undefined = sceneStemFrom(args);
    const field: string | undefined = args.positionals[1];
    const isKnownField: boolean = sceneBeatFields.includes(field as SceneBeatField);
    if (stem === undefined || !isKnownField) {
      return failure(`지울 씬과 비트 항목(${sceneBeatFields.join(', ')})을 지정해 주세요.`);
    }

    const removedOffscreen: string | undefined = flagString(args.flags, 'offscreen');
    const edited: EditSceneBeatResult = await container.scenes.editBeat({
      workspaceRoot: container.workspaceRoot,
      scene: stem,
      beatNumber,
      origin: container.prompter === undefined ? 'agent' : 'author',
      changes: {},
      removedFields: [field as SceneBeatField],
      ...(removedOffscreen === undefined ? {} : { removedOffscreen }),
    });
    return edited.ok
      ? success(`${edited.stem} 의 비트 ${beatNumber}번에서 ${field} 를 지웠습니다.`, {
          ...edited,
          beat: viewSceneBeat(edited.beat),
        })
      : failure(edited.message);
  }

  private async unsetAnchors({ container }: CommandContext, stem: string): Promise<CommandOutcome> {
    const removal: SceneAnchorRemoval = await container.scenes.questions.forget(container.workspaceRoot, stem);
    if (!removal.ok) {
      return failure(removal.message);
    }

    const removed: readonly string[] = [
      ...removal.removed,
      ...(removal.hadNoAppointments ? ['약속 없음'] : []),
    ];
    return success(
      removed.length === 0
        ? `${removal.stem} 에는 지울 시작과 약속이 없습니다.`
        : `${removal.stem} 에서 지웠습니다: ${removed.join(' · ')}. 다음 scene plot 이 다시 묻습니다.`,
      removal,
    );
  }

  private async unsetTargetLength({ container, args }: CommandContext): Promise<CommandOutcome> {
    const isAll: boolean = flagBoolean(args.flags, 'all');
    const field: string | undefined = args.positionals[isAll ? 0 : 1];
    const stem: string | undefined = sceneStemFrom(args);
    const scenes: SceneTargetLengthScenes | undefined = isAll ? 'all' : stem === undefined ? undefined : [stem];
    const isKnownField: boolean = sceneUnsetFields.includes(field as SceneUnsetField);
    if (scenes === undefined || !isKnownField) {
      return failure(`지울 씬(또는 --all)과 항목(${sceneUnsetFields.join(', ')})을 지정해 주세요.`);
    }
    if (field === 'anchors') {
      return stem === undefined || isAll
        ? failure('시작과 약속은 씬 하나씩 지웁니다: storyboard scene unset <씬> anchors')
        : await this.unsetAnchors({ container, args }, stem);
    }

    const written: SetSceneTargetLengthResult = await container.scenes.setTargetLength({
      workspaceRoot: container.workspaceRoot,
      scenes,
      targetWordCount: undefined,
    });
    if (!written.ok) {
      return failure(written.message);
    }

    return success(`씬 ${written.stems.length}개의 목표 분량을 지웠습니다.`, written);
  }
}
