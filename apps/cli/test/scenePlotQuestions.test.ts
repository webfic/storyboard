import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ChoiceRequest, IPrompter, TextRequest } from '@/adapters/prompter';
import type { ParsedArguments } from '@/cliArguments';
import { findCommand } from '@/commands/index';
import type { CommandOutcome } from '@/commands/outcome';
import { createCliContainer, type CliContainer } from '@/container';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

const silentLogger = { info: () => undefined, warn: () => undefined, error: () => undefined, show: () => undefined };

let home: string;
let workspace: string;
let previousHome: string | undefined;

interface ScriptedPrompter extends IPrompter {
  readonly announced: string[];
  readonly titles: string[];
}

function scriptedPrompter(pickLabels: readonly string[], texts: readonly string[] = []): ScriptedPrompter {
  const picks: string[] = [...pickLabels];
  const answers: string[] = [...texts];
  const announced: string[] = [];
  const titles: string[] = [];

  return {
    shouldConfirmPaidRuns: false,
    announced,
    titles,
    announce: (line: string): void => void announced.push(line),
    askText: async (request: TextRequest): Promise<string | undefined> => {
      titles.push(request.title);
      return answers.shift();
    },
    choose: async <T>(request: ChoiceRequest<T>): Promise<T | undefined> => {
      titles.push(request.title);
      const wanted: string | undefined = picks.shift();
      return request.options.find((candidate) => candidate.label === wanted)?.value;
    },
  };
}

function container(prompter?: IPrompter): CliContainer {
  return createCliContainer({
    workspacePath: workspace,
    logger: silentLogger,
    canPrompt: prompter !== undefined,
    version: '0.0.0',
    ...(prompter === undefined ? {} : { prompter }),
  });
}

async function run(
  verb: string,
  positionals: readonly string[] = [],
  flags: Record<string, string | boolean> = {},
  prompter?: IPrompter,
): Promise<CommandOutcome> {
  const command = findCommand(verb);
  if (command === undefined) {
    throw new Error(`unknown verb: ${verb}`);
  }
  const parsed: ParsedArguments = { path: verb.split(' '), flags, positionals: [...positionals] };
  return await command.execute({ container: container(prompter), args: parsed });
}

async function step(flags: Record<string, string | boolean> = {}): Promise<CommandOutcome> {
  return await run('scene plot', ['001-harbor'], { step: true, json: true, ...flags });
}

function read(path: string): string {
  return readFileSync(join(workspace, path), 'utf8');
}

function questionOf(outcome: CommandOutcome): string | undefined {
  const data: { readonly step?: string; readonly question?: { readonly id?: string } } =
    (outcome.data ?? {}) as { step?: string; question?: { id?: string } };
  return data.step === 'question' ? data.question?.id : data.step;
}

function beatsFile(): string {
  return read('scene/001-harbor.card/beats.yaml');
}

async function writeHarbor(extra: readonly string[] = [], time?: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', 'id: 001-harbor', 'characters:', '  - hana', ...extra, ''].join('\n'),
  );
  if (time !== undefined) {
    const card: string = join(workspace, 'scene/001-harbor.card/card.yaml');
    writeFileSync(card, readFileSync(card, 'utf8').replace(/^(title: .*)$/m, `$1\ntime: ${time}`));
  }
}

function hasMockBeats(): boolean {
  return beatsFile().includes('모의 비트');
}

beforeEach(async () => {
  previousHome = process.env.STORYBOARD_HOME;
  home = mkdtempSync(join(tmpdir(), 'storyboard-plot-home-'));
  process.env.STORYBOARD_HOME = home;
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-plot-ws-'));
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));
  await run('init', [], { title: '등대' });
  await run('card create', ['character', '궁수'], { name: '하나', id: 'hana' });
  await run('card create', ['background', '시골 역'], { name: '역', id: 'station' });
});

afterEach(() => {
  if (previousHome === undefined) {
    delete process.env.STORYBOARD_HOME;
  } else {
    process.env.STORYBOARD_HOME = previousHome;
  }
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('scene plot --step without a chronology (#339)', () => {
  it('asks when the scene starts and its appointments, writes the answers, then plots', async () => {
    await writeHarbor();

    const first: CommandOutcome = await step();
    expect(first.ok).toBe(true);
    expect(questionOf(first)).toBe('start');
    expect(first.data).toMatchObject({
      remaining: 2,
      reply: expect.arrayContaining(['storyboard scene plot 001-harbor --step --json --question start --answer <n>']),
    });
    expect(hasMockBeats()).toBe(false);

    const second: CommandOutcome = await step({ question: 'start', answer: '6' });
    expect(questionOf(second)).toBe('appointments');
    expect(second.message).toContain('씬 카드에 적었습니다: 시작 저녁');

    const plotted: CommandOutcome = await step({ question: 'appointments', write: '밤 9시 막차' });
    expect(plotted.ok).toBe(true);
    expect(questionOf(plotted)).toBe('plotted');
    expect(plotted.message).toContain('약속 밤 9시 막차');
    expect(read('scene/001-harbor.card/card.yaml')).toContain(
      "anchors: [{kind: start, day: 1, part: evening, from: author}, {kind: appointment, day: 1, clock: '21:00', what: 막차, from: author}]",
    );
    expect(beatsFile()).toContain('- text: 모의 비트 하나\n  time: {day: 1, part: evening, from: author}\n- text: 모의 비트 둘\n');
  });

  it('remembers «none», skips on --skip, and plots on --finish with the open questions listed', async () => {
    await writeHarbor([], '늦은 오후');

    expect(questionOf(await step())).toBe('appointments');
    expect(questionOf(await step({ question: 'appointments', skip: true }))).toBe('plotted');
    expect((await run('scene unset', ['001-harbor', 'anchors'])).message).toContain('지울 시작과 약속이 없습니다');

    const unasked: CommandOutcome = await run('scene plot', ['001-harbor'], { force: true });
    expect(unasked.message).toContain('답하지 않은 질문: 약속');

    const none: CommandOutcome = await step({ question: 'appointments', answer: '1', force: true });
    expect(none.message).toContain('약속이 없다고 적어 두었습니다');
    const memory: string[] = readdirSync(join(workspace, '.storyboard/cache/scenes'), { recursive: true }).map(String);
    expect(memory.some((path) => path.endsWith('questions.json'))).toBe(true);
    expect(questionOf(await step({ force: true }))).toBe('plotted');
    expect((await run('scene plot', ['001-harbor'], { force: true })).message).not.toContain('답하지 않은 질문');

    expect((await run('scene unset', ['001-harbor', 'anchors'])).message).toContain('약속 없음');
    expect(questionOf(await step({ force: true }))).toBe('appointments');
    expect(questionOf(await step({ finish: true, force: true }))).toBe('plotted');
  });

  it('asks again with the reason when an answer cannot be read, and refuses half-given flags', async () => {
    await writeHarbor();

    const vague: CommandOutcome = await step({ question: 'start', write: '나중에' });
    expect(vague.ok).toBe(false);
    expect(vague.message).toContain('시작하는 때로 읽지 못했습니다');
    expect((await step({ question: 'start' })).message).toContain('--answer <n>');
    expect((await step({ answer: '1' })).message).toContain('--question');
    expect((await step({ question: 'mood', answer: '1' })).ok).toBe(false);
    expect((await run('scene plot', ['001-harbor'], { step: true })).message).toContain('--json');
    expect(hasMockBeats()).toBe(false);
  });

  it('leaves an every-day appointment as a card proposal for card apply', async () => {
    await writeHarbor([], '저녁');

    const answered: CommandOutcome = await step({
      question: 'appointments',
      write: '밤 9시 막차',
      'every-day': 'station',
    });
    expect(answered.message).toContain('storyboard card apply station');

    expect((await run('card apply', ['station'])).ok).toBe(true);
    expect(read('background/station.card/statements.yaml')).toContain('매일 밤 9시 막차');
  });
});

describe('changing the start after plotting (#339)', () => {
  it('takes the old start off the first beat so a new start plots again with --force', async () => {
    await writeHarbor();
    await step({ question: 'start', write: '오후 3시 40분' });
    await step({ question: 'appointments', answer: '1' });
    expect(beatsFile()).toContain("time: {day: 1, clock: '15:40', from: author}");

    const unset: CommandOutcome = await run('scene unset', ['001-harbor', 'anchors']);
    expect(unset.message).toContain('시작 오후 3시 40분 · 약속 없음');
    expect(beatsFile()).not.toContain('15:40');

    const replotted: CommandOutcome = await step({ question: 'start', answer: '7', force: true });
    expect(questionOf(replotted)).toBe('appointments');
    const done: CommandOutcome = await step({ question: 'appointments', answer: '1', force: true });
    expect(done.ok).toBe(true);
    expect(beatsFile()).toContain('- text: 모의 비트 하나\n  time: {day: 1, part: night, from: author}\n');
  });

  it('says the answers were kept when plotting is refused', async () => {
    await writeHarbor(['beats:', '  - 첫 비트', '  - text: 막차 비트', '    time: { day: 1, clock: "21:00", from: author }']);

    const refused: CommandOutcome = await step({ question: 'start', answer: '6', force: true });
    expect(questionOf(refused)).toBe('appointments');
    const last: CommandOutcome = await step({ question: 'appointments', answer: '1', force: true });

    expect(last.ok).toBe(false);
    expect(last.message).toContain('약속이 없다고 적어 두었습니다');
    expect(last.message).toContain('비트 2 «막차 비트»');
  });
});

describe('draft generate on a scene without beats (#339)', () => {
  it('starts the automatic beats at the start the author chose', async () => {
    await writeHarbor(['anchors:', '  - { kind: start, day: 1, part: evening, from: author }']);

    const generated: CommandOutcome = await run('draft generate', ['001-harbor'], { 'no-revise': true });

    expect(generated.ok).toBe(true);
    expect(beatsFile()).toContain('- text: 모의 비트 하나\n  time: {day: 1, part: evening, from: author}\n');
  });
});

describe('scene plot in a terminal (#339)', () => {
  it('asks before plotting, takes a written answer, and asks again after an unreadable one', async () => {
    await writeHarbor();
    const prompter: ScriptedPrompter = scriptedPrompter(
      ['직접 쓰기', '직접 쓰기', '직접 쓰기'],
      ['나중에', '오후 3시 40분', '밤 9시 막차', ''],
    );

    const plotted: CommandOutcome = await run('scene plot', ['001-harbor'], {}, prompter);

    expect(plotted.ok).toBe(true);
    expect(prompter.titles[0]).toBe('이 씬은 언제 시작하나요?');
    expect(prompter.announced).toEqual([
      '시작하는 때로 읽지 못했습니다: 나중에 (예: 저녁, 오후 3시 40분)',
      '씬 카드에 적었습니다: 시작 오후 3시 40분',
      '씬 카드에 적었습니다: 약속 밤 9시 막차',
    ]);
    expect(beatsFile()).toContain("- text: 모의 비트 하나\n  time: {day: 1, clock: '15:40', from: author}\n");
  });

  it('does not ask when the scene keeps its beats', async () => {
    await writeHarbor(['beats:', '  - 있던 비트']);
    const prompter: ScriptedPrompter = scriptedPrompter([]);

    expect((await run('scene plot', ['001-harbor'], {}, prompter)).message).toContain('--force');
    expect(prompter.titles).toEqual([]);
  });
});

describe('scene plot with a chronology (#339)', () => {
  it('asks nothing it already knows and gives the model the cast appointment as a fixed time', async () => {
    await writeHarbor([], '저녁');
    expect((await run('chronology place', ['001-harbor', '2'])).ok).toBe(true);
    expect(
      (await run('chronology event add', ['train'], { when: '2일째 밤 9시', what: '막차', who: 'hana' })).ok,
    ).toBe(true);

    expect(await container().scenes.questions.fixedTimes(container().workspaceRoot, '001-harbor')).toEqual({
      lines: ['연대기의 약속 밤 9시 막차'],
    });
    const plotted: CommandOutcome = await step();

    expect(questionOf(plotted)).toBe('plotted');
    expect(plotted.message).not.toContain('답하지 않은 질문');
  });

  it('still asks for appointments when the chronology has none for this cast', async () => {
    await writeHarbor([], '저녁');
    await run('chronology place', ['001-harbor', '2']);
    await run('chronology event add', ['train'], { when: '3일째 밤 9시', what: '막차', who: 'hana' });

    expect(questionOf(await step())).toBe('appointments');
  });
});

describe('scene plot --force with the author values (#339)', () => {
  it('writes nothing and lists the values when the fresh beats have no place for them', async () => {
    await writeHarbor([
      'beats:',
      '  - 첫 비트',
      '  - text: 막차 비트',
      '    time: { day: 1, clock: "21:00", from: author }',
    ], '저녁');
    const before: string = beatsFile();

    const refused: CommandOutcome = await run('scene plot', ['001-harbor'], { force: true });

    expect(refused.ok).toBe(false);
    expect(refused.message).toContain('비트 2 «막차 비트» · 밤 9시');
    expect(refused.message).toContain('scene unset');
    expect(beatsFile()).toBe(before);

    const all: CommandOutcome = await run('scene plot', [], { all: true, force: true });
    expect(all.data).toMatchObject({ failures: ['001-harbor (작가의 값을 놓지 못함)'] });
  });
});
