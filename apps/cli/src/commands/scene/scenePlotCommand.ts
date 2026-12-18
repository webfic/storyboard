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
import type { BeatMove, GenerateSceneBeatsResult, OffscreenSummary, SceneQuestionLookup } from '@storyboard/story-app';
import type { UnplacedAuthorValue } from '@storyboard/story-format';

interface PlotOptions {
  readonly force: boolean;
  readonly dryRun: boolean;
  readonly gaps: boolean;
  readonly lead: readonly string[];
}

type PlottedBeats = Extract<GenerateSceneBeatsResult, { kind: 'proposed' | 'filled' }>;

function describeOffscreen(summary: OffscreenSummary | undefined, written: boolean): string[] {
  if (summary === undefined) {
    return [];
  }

  const { filled, coveredByChronology, open, failure: problem } = summary;
  return [
    ...(filled.length === 0
      ? []
      : [
          `화면 밖 항목 ${filled.length}개를 ${written ? '채웠습니다' : '제안했습니다 (적용하지 않음)'} (에이전트 작성, scene unset <씬> --beat <n> offscreen --offscreen <인물> 로 지움):`,
          ...filled.map(({ who, beat, place, doing }) => `  비트 ${beat} ${who}: ${place === undefined ? '' : `${place}에서 `}${doing}`),
        ]),
    ...(coveredByChronology === 0 ? [] : [`시간표의 일이 이미 채운 빈 곳 ${coveredByChronology}개는 두었습니다.`]),
    ...(open === 0 ? [] : [`화면 밖이 비어 있는 곳 ${open}개는 채우지 못했습니다 (scene plot <씬> --gaps 로 다시).`]),
    ...(problem === undefined ? [] : [problem]),
  ];
}

function describePlotted(beatGeneration: PlottedBeats): string {
  const count: number = beatGeneration.beats.length;
  if (beatGeneration.kind === 'filled') {
    return beatGeneration.offscreen === undefined
      ? `비트 ${count}개에 화면 밖이 빈 곳이 없습니다.`
      : `비트 ${count}개는 그대로 두고 화면 밖 빈 곳만 봤습니다.`;
  }
  return beatGeneration.written ? `비트 ${count}개를 카드에 썼습니다.` : `비트 ${count}개를 제안했습니다 (적용하지 않음).`;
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
  private readonly offscreenByStem: Record<string, readonly string[]> = {};
  private proposed: number = 0;

  public recordOffscreen(stem: string, lines: readonly string[]): void {
    if (lines.length > 0) {
      this.offscreenByStem[stem] = lines;
    }
  }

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
    } else if (beatGeneration.kind !== 'kept') {
      this.proposed += 1;
    }
  }

  public toOutcome(sceneCount: number, { dryRun, gaps }: PlotOptions): CommandOutcome {
    const { failures, proposed } = this;
    const done: string = gaps ? '화면 밖 빈 곳을 봤습니다' : dryRun ? '비트를 제안했습니다 (적용하지 않음)' : '비트를 썼습니다';
    const stems: string[] = [...new Set([...Object.keys(this.offscreenByStem), ...Object.keys(this.movesByStem)])];

    return {
      ok: failures.length === 0,
      message: [
        failures.length === 0
          ? `씬 ${proposed}개의 ${done}, ${sceneCount - proposed}개는 그대로 둡니다.`
          : `${failures.length}건 실패 (${proposed}개 처리): ${failures.join(', ')}`,
        ...stems.flatMap((stem) => [
          `[${stem}]`,
          ...(this.offscreenByStem[stem] ?? []),
          ...describeMovesToCheck(this.movesByStem[stem] ?? []),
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
    usage: 'scene plot <stem> | --all [--gaps] [--step --json [--question <id> --answer <n> | --write <text> | --skip] | --finish]',
    summary:
      '씬 카드의 사건 비트를 전개해 beats 필드에 쓰고, 인물이 빠졌다 다시 나오는 곳에 화면 밖 항목을 채웁니다. 먼저 씬이 시작하는 때와 약속을 묻습니다 (--force 로 다시, --dry-run 은 제안만, --gaps 는 화면 밖만, 에이전트는 --step --json)',
    flags: ['all', 'force', 'dry-run', 'gaps', 'step', 'question', 'answer', 'write', 'every-day', 'skip', 'finish'],
    examples: [
      'storyboard scene plot 001-scene-1-1',
      'storyboard scene plot --all --dry-run',
      'storyboard scene plot 3 --gaps',
      'storyboard scene plot 3 --step --json',
      'storyboard scene plot 3 --step --json --question start --write "오후 3시 40분"',
    ],
  };

  public async execute({ container, args }: CommandContext): Promise<CommandOutcome> {
    const force: boolean = flagBoolean(args.flags, 'force');
    const dryRun: boolean = flagBoolean(args.flags, 'dry-run');
    const gaps: boolean = flagBoolean(args.flags, 'gaps');
    if (gaps && (force || flagBoolean(args.flags, 'step'))) {
      return failure('--gaps 는 지금 비트를 두고 화면 밖 빈 곳만 채웁니다. --force, --step 과 함께 쓰지 않습니다.');
    }

    if (flagBoolean(args.flags, 'all')) {
      return this.plotAllScenes(container, { force, dryRun, gaps, lead: [] });
    }

    const stem: string | undefined = await resolveSceneStemFrom(container, args);
    if (stem === undefined) {
      return failure('씬 stem을 지정해 주세요. 예: storyboard scene plot 001-scene-1-1');
    }

    if (flagBoolean(args.flags, 'step')) {
      return this.runStep(container, stem, args.flags, force);
    }
    if (container.prompter !== undefined && !flagBoolean(args.flags, 'json') && !dryRun && !gaps && (force || !(await hasBeats(container, stem)))) {
      await askSceneQuestionsInTerminal(container.prompter, container, stem);
    }

    return this.plotOne(container, stem, { force, dryRun, gaps, lead: [] });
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
      : this.plotOne(container, stem, { force, dryRun: false, gaps: false, lead: turn.written });
  }

  private async plotOne(container: CliContainer, stem: string, options: PlotOptions): Promise<CommandOutcome> {
    const beatGeneration: GenerateSceneBeatsResult = await this.generateBeats(container, stem, options);
    if (!beatGeneration.ok) {
      return failure([...options.lead, describeFailure(beatGeneration)].join('\n'), beatGeneration);
    }

    if (options.gaps && beatGeneration.kind === 'kept') {
      return failure([...options.lead, '비트가 없습니다. 먼저 storyboard scene plot <씬> 으로 비트를 뽑으세요.'].join('\n'), beatGeneration);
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
        describePlotted(beatGeneration),
        ...describeOffscreen(beatGeneration.offscreen, beatGeneration.written),
        ...describeMovesToCheck(moves),
        ...questions,
      ].join('\n'),
      {
        step: 'plotted',
        stem,
        beats: beatGeneration.beats.map(viewProposedBeat),
        written: beatGeneration.written,
        movesToCheck: moves,
        ...(beatGeneration.offscreen === undefined ? {} : { offscreen: beatGeneration.offscreen }),
      },
    );
  }

  private async plotAllScenes(container: CliContainer, options: PlotOptions): Promise<CommandOutcome> {
    const stems: string[] = (await container.drafts.listScenes(container.workspaceRoot)).map(
      (scene) => scene.stem,
    );
    const tally: ScenePlotTally = new ScenePlotTally();

    for (const stem of stems) {
      const beatGeneration: GenerateSceneBeatsResult = await this.generateBeats(container, stem, options);
      tally.record(stem, beatGeneration);
      if (beatGeneration.ok && beatGeneration.kind !== 'kept') {
        container.logger.info(`${stem}: 비트 ${beatGeneration.beats.length}개`);
        tally.recordOffscreen(stem, describeOffscreen(beatGeneration.offscreen, beatGeneration.written));
        tally.recordMoves(stem, container.drafts.findMovesToCheck(beatGeneration.beats));
        tally.recordQuestions(await openQuestionLines(container, stem));
      }
    }

    return tally.toOutcome(stems.length, options);
  }

  private generateBeats(container: CliContainer, stem: string, options: PlotOptions): Promise<GenerateSceneBeatsResult> {
    return container.drafts.generateBeats({
      workspaceRoot: container.workspaceRoot,
      sceneUri: sceneUriFor(container.workspaceRoot, stem),
      fileName: `${stem}.card`,
      force: options.force,
      dryRun: options.dryRun,
      ...(options.gaps ? { gapsOnly: true } : {}),
    });
  }
}
