import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import type { CommandSpec } from '@/commands/catalog';
import { flagBoolean } from '@/cliArguments';
import {
  askSceneQuestionsInTerminal,
  describeOpenSceneQuestions,
  describeSceneQuestion,
  readSceneStepInput,
  runSceneQuestionStep,
  viewSceneQuestion,
  type SceneStepInput,
  type SceneStepTurn,
} from '@/commands/scene/scenePlotQuestions';
import { failure, success } from '@/commands/outcomes';
import { describeMovesToCheck } from '@/commands/scene/beatMoveViews';
import { viewProposedBeat } from '@/commands/scene/sceneBeatViews';
import { resolveSceneStemFrom, sceneUriFor } from '@/commands/sceneArguments';
import type { CliContainer } from '@/container';
import type { BeatMove, GenerateSceneBeatsResult, SceneQuestionLookup } from '@storyboard/story-app';
import type { UnplacedAuthorValue } from '@storyboard/story-format';

interface PlotOptions {
  readonly force: boolean;
  readonly dryRun: boolean;
  readonly lead: readonly string[];
}

function describeUnplaced(unplaced: readonly UnplacedAuthorValue[]): string[] {
  return unplaced.map(({ beat, text, time, offscreen }) =>
    [`  비트 ${beat} «${text}»`, time ?? '', ...offscreen.map((entry) => `화면 밖 ${entry}`)].filter(Boolean).join(' · '),
  );
}

function describeFailure(beatGeneration: Extract<GenerateSceneBeatsResult, { ok: false }>): string {
  return beatGeneration.kind === 'unplaced'
    ? [beatGeneration.message, ...describeUnplaced(beatGeneration.unplaced), '새 비트에 그 시각의 비트가 오도록 다시 뽑거나, scene unset <씬> --beat <n> time (화면 밖 항목은 offscreen --offscreen <인물>) 로 그 값을 지운 뒤 다시 뽑으세요.'].join('\n')
    : beatGeneration.message;
}

async function hasBeats(container: CliContainer, stem: string): Promise<boolean> {
  const roster: Awaited<ReturnType<CliContainer['drafts']['loadSceneRoster']>> = await container.drafts.loadSceneRoster(container.workspaceRoot);
  return roster.entries.some((entry) => entry.file.stem === stem && entry.content.beats.length > 0);
}

async function openQuestionLines(container: CliContainer, stem: string): Promise<string[]> {
  const opened: SceneQuestionLookup = await container.scenes.questions.open(container.workspaceRoot, stem);
  return opened.ok ? describeOpenSceneQuestions(opened.view) : [];
}

class ScenePlotTally {
  private readonly beatsByStem: Record<string, unknown> = {};
  private readonly failures: string[] = [];
  private readonly movesByStem: Record<string, readonly BeatMove[]> = {};
  private readonly questionLines: string[] = [];
  private proposed: number = 0;

  public recordQuestions(lines: readonly string[]): void {
    this.questionLines.push(...lines);
  }

  public recordMoves(stem: string, moves: readonly BeatMove[]): void {
    if (moves.length > 0) {
      this.movesByStem[stem] = moves;
    }
  }

  public record(stem: string, beatGeneration: GenerateSceneBeatsResult): void {
    this.beatsByStem[stem] = beatGeneration.ok
      ? { ...beatGeneration, beats: beatGeneration.beats.map(viewProposedBeat) }
      : beatGeneration;
    if (!beatGeneration.ok) {
      this.failures.push(beatGeneration.kind === 'unplaced' ? `${stem} (작가의 값을 놓지 못함)` : stem);
    } else if (beatGeneration.kind === 'proposed') {
      this.proposed += 1;
    }
  }

  public toOutcome(sceneCount: number, dryRun: boolean): CommandOutcome {
    const { failures, proposed } = this;

    return {
      ok: failures.length === 0,
      message: [
        failures.length === 0
          ? `씬 ${proposed}개의 비트를 ${dryRun ? '제안했습니다 (적용하지 않음)' : '썼습니다'}, ${sceneCount - proposed}개는 그대로 둡니다.`
          : `${failures.length}건 실패 (비트 ${proposed}개 처리): ${failures.join(', ')}`,
        ...Object.entries(this.movesByStem).flatMap(([stem, moves]) => [
          `[${stem}]`,
          ...describeMovesToCheck(moves),
        ]),
        ...this.questionLines,
      ].join('\n'),
      data: { proposed, failures, results: this.beatsByStem, movesToCheck: this.movesByStem },
    };
  }
}

export class ScenePlotCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'scene plot',
    writesWorkspace: true,
    group: '씬',
    usage: 'scene plot <stem> | --all [--step --json [--question <id> --answer <n> | --write <text> | --skip] | --finish]',
    summary:
      '씬 카드의 사건 비트를 전개해 beats 필드에 씁니다. 먼저 씬이 시작하는 때와 약속을 묻습니다 (--force 로 다시, --dry-run 은 제안만, 에이전트는 --step --json)',
    flags: ['all', 'force', 'dry-run', 'step', 'question', 'answer', 'write', 'every-day', 'skip', 'finish'],
    examples: [
      'storyboard scene plot 001-scene-1-1',
      'storyboard scene plot --all --dry-run',
      'storyboard scene plot 3 --step --json',
      'storyboard scene plot 3 --step --json --question start --write "오후 3시 40분"',
    ],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const force: boolean = flagBoolean(args.flags, 'force');
    const dryRun: boolean = flagBoolean(args.flags, 'dry-run');

    if (flagBoolean(args.flags, 'all')) {
      return this.plotAllScenes(container, force, dryRun);
    }

    const stem: string | undefined = await resolveSceneStemFrom(container, args);
    if (stem === undefined) {
      return failure('씬 stem을 지정해 주세요. 예: storyboard scene plot 001-scene-1-1');
    }

    if (flagBoolean(args.flags, 'step')) {
      return this.runStep(container, stem, args.flags, force);
    }
    if (container.prompter !== undefined && !flagBoolean(args.flags, 'json') && !dryRun && (force || !(await hasBeats(container, stem)))) {
      await askSceneQuestionsInTerminal(container.prompter, container, stem);
    }

    return this.plotOne(container, stem, { force, dryRun, lead: [] });
  }

  private async runStep(
    container: CliContainer,
    stem: string,
    flags: Readonly<Record<string, string | boolean>>,
    force: boolean,
  ): Promise<CommandOutcome> {
    const input: SceneStepInput | string = readSceneStepInput(flags);
    if (!flagBoolean(flags, 'json') || flagBoolean(flags, 'dry-run')) {
      return failure('--step 은 --json 과 함께, --dry-run 없이 씁니다: storyboard scene plot <씬> --step --json');
    }
    if (typeof input === 'string') {
      return failure(input);
    }

    const turn: SceneStepTurn = await runSceneQuestionStep(container, stem, input);
    if (turn.kind === 'failed') {
      return failure(turn.message);
    }

    return turn.kind === 'ask'
      ? success(describeSceneQuestion(turn), viewSceneQuestion(turn))
      : this.plotOne(container, stem, { force, dryRun: false, lead: turn.written });
  }

  private async plotOne(container: CliContainer, stem: string, options: PlotOptions): Promise<CommandOutcome> {
    const beatGeneration: GenerateSceneBeatsResult = await this.generateBeats(container, stem, options.force, options.dryRun);
    if (!beatGeneration.ok) {
      return failure([...options.lead, describeFailure(beatGeneration)].join('\n'), beatGeneration);
    }

    const questions: readonly string[] = await openQuestionLines(container, stem);
    if (beatGeneration.kind === 'kept') {
      return success(
        [...options.lead, `이미 비트 ${beatGeneration.beats.length}개가 있습니다 (--force 로 다시 뽑습니다).`, ...questions].join('\n'),
        { step: 'plotted', stem, beats: beatGeneration.beats.map(viewProposedBeat), written: false },
      );
    }

    const moves: readonly BeatMove[] = container.drafts.findMovesToCheck(beatGeneration.beats);
    return success(
      [
        ...options.lead,
        beatGeneration.written
          ? `비트 ${beatGeneration.beats.length}개를 카드에 썼습니다.`
          : `비트 ${beatGeneration.beats.length}개를 제안했습니다 (적용하지 않음).`,
        ...describeMovesToCheck(moves),
        ...questions,
      ].join('\n'),
      {
        step: 'plotted',
        stem,
        beats: beatGeneration.beats.map(viewProposedBeat),
        written: beatGeneration.written,
        movesToCheck: moves,
      },
    );
  }

  private async plotAllScenes(
    container: CliContainer,
    force: boolean,
    dryRun: boolean,
  ): Promise<CommandOutcome> {
    const stems: string[] = (await container.drafts.listScenes(container.workspaceRoot)).map(
      (scene) => scene.stem,
    );
    const tally: ScenePlotTally = new ScenePlotTally();

    for (const stem of stems) {
      const beatGeneration: GenerateSceneBeatsResult = await this.generateBeats(
        container,
        stem,
        force,
        dryRun,
      );
      tally.record(stem, beatGeneration);
      if (beatGeneration.ok && beatGeneration.kind === 'proposed') {
        container.logger.info(`${stem}: 비트 ${beatGeneration.beats.length}개`);
        tally.recordMoves(stem, container.drafts.findMovesToCheck(beatGeneration.beats));
        tally.recordQuestions(await openQuestionLines(container, stem));
      }
    }

    return tally.toOutcome(stems.length, dryRun);
  }

  private generateBeats(
    container: CliContainer,
    stem: string,
    force: boolean,
    dryRun: boolean,
  ): Promise<GenerateSceneBeatsResult> {
    return container.drafts.generateBeats({
      workspaceRoot: container.workspaceRoot,
      sceneUri: sceneUriFor(container.workspaceRoot, stem),
      fileName: `${stem}.card`,
      force,
      dryRun,
    });
  }
}
