import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ParsedArguments } from '@/cliArguments';
import { checkChronology } from '@/commands/chronology/chronologyDoctorCheck';
import type { DoctorCheck } from '@/commands/doctorCheck';
import { findCommand } from '@/commands/index';
import type { CommandOutcome } from '@/commands/outcome';
import { createCliContainer, type CliContainer } from '@/container';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

const silentLogger = { info: () => undefined, warn: () => undefined, error: () => undefined, show: () => undefined };
const chronologyFile: string = '.storyboard/chronology.yaml';

let home: string;
let workspace: string;
let previousHome: string | undefined;

function container(): CliContainer {
  return createCliContainer({ workspacePath: workspace, logger: silentLogger, canPrompt: false, version: '0.0.0' });
}

async function run(
  verb: string,
  positionals: readonly string[] = [],
  flags: Record<string, string | boolean> = {},
): Promise<CommandOutcome> {
  const command = findCommand(verb);
  if (command === undefined) {
    throw new Error(`unknown verb: ${verb}`);
  }
  const parsed: ParsedArguments = { path: verb.split(' '), flags, positionals: [...positionals] };
  return await command.execute({ container: container(), args: parsed });
}

function read(path: string): string {
  return readFileSync(join(workspace, path), 'utf8');
}

function idOf(bundle: string): string {
  const match: RegExpMatchArray | null = /^id: (\S+)$/m.exec(read(`${bundle}/card.yaml`));
  if (match?.[1] === undefined) {
    throw new Error(`no id in ${bundle}`);
  }
  return match[1];
}

async function writeScene(stem: string, beats: readonly string[]): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', `id: ${stem}`, 'beats:', ...beats.map((beat) => `  - ${beat}`), ''].join('\n'),
  );
}

beforeEach(async () => {
  previousHome = process.env.STORYBOARD_HOME;
  home = mkdtempSync(join(tmpdir(), 'storyboard-chronology-home-'));
  process.env.STORYBOARD_HOME = home;
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-chronology-ws-'));
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));
  await run('init', [], { title: '등대' });
  await run('card create', ['character', '궁수'], { name: '하나', id: 'hana' });
  await run('card create', ['character', '우체부'], { name: '준', id: 'jun' });
  await run('card create', ['background', '바닷가 항구'], { name: '항구', id: 'harbor' });
  await run('card create', ['background', '시골 역'], { name: '역', id: 'station' });
  await writeScene('001-harbor', ['하나가 항구에 선다.', '배가 들어온다.']);
  await writeScene('002-station', ['하나가 역에 내린다.', '기차가 떠난다.']);
  await writeScene('003-letter', ['편지가 온다.', '하나가 읽는다.']);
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

describe('a work without a chronology (#339)', () => {
  it('says there is none, writes nothing, and doctor stays quiet', async () => {
    const shown: CommandOutcome = await run('chronology show');

    expect(shown.ok).toBe(true);
    expect(shown.message).toContain('이 작품에는 연대기가 없습니다');
    expect(shown.data).toMatchObject({ exists: false, rows: [] });
    expect(existsSync(join(workspace, chronologyFile))).toBe(false);
    expect(await checkChronology(container())).toEqual([]);
  });
});

describe('chronology place and show (#339)', () => {
  it('places scenes by their ids and lists the flashback before the first day', async () => {
    expect((await run('chronology place', ['001', '1'])).ok).toBe(true);
    expect((await run('chronology place', ['002-station', '2일째'])).ok).toBe(true);
    expect((await run('chronology place', ['letter', '7년', '전'], { past: true })).ok).toBe(true);

    const file: string = read(chronologyFile);
    expect(file).toContain(`scene: ${idOf('scene/001-harbor.card')}`);
    expect(file).toContain('years: 7');
    expect(file).toContain('aside: past');
    expect(file).not.toContain('001-harbor');

    const shown: CommandOutcome = await run('chronology show');
    const lines: readonly string[] = shown.message.split('\n');
    const lineOf = (text: string): number => lines.findIndex((line) => line.includes(text));
    expect(lineOf('7년 전')).toBeLessThan(lineOf('1일째'));
    expect(lineOf('1일째')).toBeLessThan(lineOf('2일째'));
    expect(lineOf('씬 003-letter')).toBeLessThan(lineOf('씬 001-harbor'));
    expect(shown.message).not.toContain('! ');
  });

  it('refuses a scene it does not know, a time of day, and words it cannot read', async () => {
    expect(await run('chronology place', ['ghost', '1'])).toMatchObject({ ok: false, message: '씬이 없습니다: ghost' });
    expect((await run('chronology place', ['001', '3일째', '오후', '4시'])).message).toContain('씬 카드에');
    expect((await run('chronology place', ['001', '언젠가'])).message).toContain('몇째 날인지');
    expect((await run('chronology place', ['001'])).ok).toBe(false);
    expect(existsSync(join(workspace, chronologyFile))).toBe(false);
  });

  it('notes a scene placed earlier than the one before it, and takes it back with unplace', async () => {
    await run('chronology place', ['001', '2']);
    const placed: CommandOutcome = await run('chronology place', ['002', '1']);
    expect(placed.message).toContain('! 씬 002-station이(가) 앞 씬 001-harbor보다 이른 때입니다');

    expect((await run('chronology unplace', ['002'])).ok).toBe(true);
    expect((await run('chronology unplace', ['002'])).ok).toBe(false);
    expect((await run('chronology show')).data).toMatchObject({ unplaced: ['002-station', '003-letter'] });
  });

  it('writes the first day and its date', async () => {
    await run('chronology set', [], { 'day-one': '하나가 항구에 내린 날', date: '2031-03-02' });
    await run('chronology place', ['002', '2']);

    expect(read(chronologyFile)).toContain("date: '2031-03-02'");
    expect((await run('chronology show')).message).toContain('2031-03-03 (2일째)');
    expect((await run('chronology set', [], { date: '2031-02-30' })).ok).toBe(false);
    expect((await run('chronology set')).ok).toBe(false);
  });
});

describe('chronology event (#339)', () => {
  it('adds an event with card ids, changes only what it is given, and removes it', async () => {
    const added: CommandOutcome = await run('chronology event add', ['letter'], {
      when: '7년 전',
      what: '준이 편지를 숨긴다',
      who: 'jun',
      learns: 'hana@003',
      reveal: '003',
    });
    expect(added.ok).toBe(true);

    const file: string = read(chronologyFile);
    expect(file).toContain(`- ${idOf('character/jun.card')}`);
    expect(file).toContain(`who: ${idOf('character/hana.card')}`);
    expect(file).toContain(`reveal: ${idOf('scene/003-letter.card')}`);

    await run('chronology event set', ['letter'], { what: '준이 편지를 감춘다', tell: true });
    const changed: string = read(chronologyFile);
    expect(changed).toContain('what: 준이 편지를 감춘다');
    expect(changed).toContain('tell: true');
    expect(changed).toContain(`reveal: ${idOf('scene/003-letter.card')}`);

    expect((await run('chronology event remove', ['letter'])).ok).toBe(true);
    expect((await run('chronology event remove', ['letter'])).ok).toBe(false);
    expect(read(chronologyFile)).not.toContain('letter');
  });

  it('refuses a second event with the same id, a bad id, a missing part and a card it does not know', async () => {
    await run('chronology event add', ['letter'], { when: '1', what: '편지가 온다' });

    expect((await run('chronology event add', ['letter'], { when: '1', what: '또' })).message).toContain('이미 있는 사건');
    expect((await run('chronology event add', ['Bad_Id'], { when: '1', what: '또' })).ok).toBe(false);
    expect((await run('chronology event add', ['no-what'], { when: '1' })).message).toContain('--what');
    expect((await run('chronology event add', ['ghost'], { when: '1', what: '또', who: 'ghost' })).message).toBe(
      '인물 카드가 없습니다: ghost',
    );
    expect((await run('chronology event add', ['bad-learns'], { when: '1', what: '또', learns: 'hana' })).ok).toBe(false);
    expect((await run('chronology event set', ['missing'], { what: '또' })).ok).toBe(false);
  });

  it('warns when a character is in two places at the same clock time', async () => {
    await run('chronology place', ['001', '1']);
    await run('chronology place', ['002', '1']);
    await run('scene set', ['001-harbor'], { beat: '1', cast: 'hana', place: 'harbor', time: '오후 3시' });
    await run('scene set', ['002-station'], { beat: '1', cast: 'hana', place: 'station', time: '오후 3시' });

    const shown: CommandOutcome = await run('chronology show', [], { who: 'hana' });
    expect(shown.message).toContain('! 하나이(가) 1일째 같은 시각에 두 곳에 있습니다');

    const checks: DoctorCheck[] = await checkChronology(container());
    expect(checks[0]).toMatchObject({ status: 'warn', label: '연대기' });
  });
});

describe('the chronology follows the scenes and cards it points at (#339)', () => {
  it('moves what a removed scene revealed to the next scene and drops its placement', async () => {
    await run('chronology place', ['002', '2']);
    await run('chronology event add', ['letter'], { when: '7년 전', what: '편지를 숨긴다', reveal: '002' });
    const nextId: string = idOf('scene/003-letter.card');

    const removed: CommandOutcome = await run('scene remove', ['002']);
    expect(removed.message).toContain('사건 letter');

    const file: string = read(chronologyFile);
    expect(file).toContain(`reveal: ${nextId}`);
    expect(file).not.toContain('day: 2');
  });

  it('drops a removed card from the events, and names the file before it is forced', async () => {
    await run('chronology event add', ['letter'], { when: '7년 전', what: '편지를 숨긴다', who: 'jun,hana', place: 'harbor' });

    const refused: CommandOutcome = await run('card remove', ['jun']);
    expect(refused.message).toContain(chronologyFile);
    expect(read(chronologyFile)).toContain(idOf('character/jun.card'));

    const junId: string = idOf('character/jun.card');
    expect((await run('card remove', ['jun'], { force: true })).ok).toBe(true);
    const file: string = read(chronologyFile);
    expect(file).not.toContain(junId);
    expect(file).toContain(idOf('character/hana.card'));
  });

  it('keeps a renamed scene in place because it holds ids', async () => {
    await run('chronology place', ['001', '1']);
    const before: string = read(chronologyFile);

    expect((await run('scene rename', ['001-harbor'], { to: 'pier' })).ok).toBe(true);
    expect(read(chronologyFile)).toBe(before);
    expect((await run('chronology show')).message).toContain('씬 001-pier');
  });

  it('fails show, edits and doctor on a file it cannot read', async () => {
    writeFileSync(join(workspace, chronologyFile), 'scenes:\n  - {scene: x, from: author}\n');

    expect((await run('chronology show')).message).toContain('chronology.yaml 의 형식이 올바르지 않습니다');
    expect((await run('chronology place', ['001', '1'])).ok).toBe(false);
    expect((await checkChronology(container()))[0]).toMatchObject({ status: 'fail' });
  });
});
