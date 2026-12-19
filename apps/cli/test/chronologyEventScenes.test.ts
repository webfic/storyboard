import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

import { CommandDispatcher, type DispatchDependencies } from '@/commands/commandDispatcher';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};
const chronologyFile: string = '.storyboard/chronology.yaml';

interface Outcome {
  readonly exitCode: number;
  readonly text: string;
  readonly data: Record<string, unknown>;
}

let home: string;
let workspace: string;

function deps(): DispatchDependencies {
  return { version: '0.0.0', cwd: workspace, isInteractive: false, createLogger: () => silentLogger };
}

async function cli(...args: string[]): Promise<Outcome> {
  const result = await new CommandDispatcher(deps()).dispatch([...args, '--json']);
  const parsed = JSON.parse(result.stdout || result.stderr) as { message?: string; data?: Record<string, unknown> };
  return { exitCode: result.exitCode, text: parsed.message ?? '', data: parsed.data ?? {} };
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

function sceneBundles(): string[] {
  return readdirSync(join(workspace, 'scene')).sort();
}

async function writeScene(stem: string, characters: readonly string[], beat: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    [
      'type: scene',
      `id: ${stem}`,
      ...(characters.length === 0 ? [] : ['characters:', ...characters.map((id) => `  - ${id}`)]),
      'beats:',
      `  - ${beat}`,
      '',
    ].join('\n'),
  );
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-event-scene-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-event-scene-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  expect((await cli('init', '--title', '등대 시험', '--genre', '미스터리')).exitCode).toBe(0);
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  await cli('card', 'create', 'character', '우체부', '--name', '준', '--id', 'jun');
  await cli('card', 'create', 'background', '바닷가 항구', '--name', '항구', '--id', 'harbor');
  await writeScene('001-harbor', ['hana'], '하나가 항구에 선다');
  await writeScene('002-station', ['hana'], '하나가 역에 내린다');
  await writeScene('003-letter', ['jun'], '준이 편지를 건넨다');
  await cli('chronology', 'place', '001', '1');
  await cli('chronology', 'place', '002', '2');
  await cli('chronology', 'place', '003', '3');
  const added: Outcome = await cli(
    'chronology', 'event', 'add', 'post-office',
    '--when', '2일째 아침', '--what', '준이 우체국에서 소포를 찾는다', '--who', 'jun', '--place', 'harbor',
  );
  expect(added.exitCode, added.text).toBe(0);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('scenes from chronology events (#339 step 11)', () => {
  it('shows the plan on --dry-run and writes nothing', async () => {
    const before: string = read(chronologyFile);
    const planned: Outcome = await cli('chronology', 'scene', 'post-office', '--dry-run');

    expect(planned.exitCode, planned.text).toBe(0);
    expect(planned.text).toContain('넣을 자리: 002-station 뒤 · 2일째 아침');
    expect(planned.text).toContain('인물: 준');
    expect(planned.text).toContain('곳: 항구');
    expect(planned.data).toMatchObject({ isDryRun: true, plan: { after: '002-station', cast: ['준'], isPast: false } });
    expect(read(chronologyFile)).toBe(before);
    expect(sceneBundles()).toEqual(['001-harbor.card', '002-station.card', '003-letter.card']);
  });

  it('makes the scene on the event day and leaves the happening in one place only', async () => {
    expect((await cli('draft', 'generate', '003-letter', '--no-revise')).exitCode).toBe(0);

    const made: Outcome = await cli('chronology', 'scene', 'post-office');

    expect(made.exitCode, made.text).toBe(0);
    expect(made.text.split('\n')[0]).toBe('003-post-office.card 를 만들었습니다.');
    expect(made.data).toMatchObject({ stem: '003-post-office' });
    expect(sceneBundles()).toEqual(['001-harbor.card', '002-station.card', '003-post-office.card', '004-letter.card']);
    const card: string = read('scene/003-post-office.card/card.yaml');
    expect(card).toContain(`cast: [${idOf('character/jun.card')}]`);
    expect(card).toContain(`place: ${idOf('background/harbor.card')}`);
    expect(card).toContain('time: 아침');
    expect(read('scene/003-post-office.card/beats.yaml')).toContain('준이 우체국에서 소포를 찾는다');
    expect(made.data).toMatchObject({ isBeatWritten: true });

    const chronology: string = read(chronologyFile);
    expect(chronology).not.toContain('post-office');
    expect(chronology).not.toContain('준이 우체국에서 소포를 찾는다');
    expect(chronology).toContain(`scene: ${idOf('scene/003-post-office.card')}`);
    expect(made.text).toContain('연대기에서 사건 post-office를 빼고 씬을 그 날에 놓았습니다.');
    expect(made.text).toContain('초고가 «낡음»이 된 씬: 004-letter');

    const shown: Outcome = await cli('chronology', 'show');
    expect(shown.text).not.toContain('우체국');
    expect((await cli('chronology', 'scene', 'post-office')).exitCode).not.toBe(0);
  });

  it('names only the scenes it made stale and says a reseal keeps their drafts (#362)', async () => {
    expect((await cli('draft', 'generate', '003-letter', '--no-revise')).exitCode).toBe(0);
    expect((await cli('draft', 'generate', '002-station', '--no-revise')).exitCode).toBe(0);
    expect((await cli('chronology', 'place', '003', '4')).exitCode).toBe(0);
    const listed: Outcome = await cli('scene', 'list');
    expect(listed.data).toMatchObject({
      scenes: [{ stem: '001-harbor' }, { stem: '002-station', draft: 'ready' }, { stem: '003-letter', draft: 'stale' }],
    });

    const made: Outcome = await cli('chronology', 'scene', 'post-office', '--after', '001');

    expect(made.exitCode, made.text).toBe(0);
    expect(sceneBundles()).toEqual(['001-harbor.card', '002-post-office.card', '003-station.card', '004-letter.card']);
    expect(made.text).toContain('초고가 «낡음»이 된 씬: 003-station\n');
    expect(made.text).toContain('storyboard state reseal 3 로');
    expect(made.text).toContain('봉인하면 초고의 «낡음»도 지워지고, draft generate --all 은 이 씬의 초고를 다시 만들지 않습니다.');
    expect(made.text).not.toContain('004-letter');
  });

  it('asks where a past event goes and refuses a place before its reveal', async () => {
    await cli(
      'chronology', 'event', 'add', 'letter',
      '--when', '7년 전', '--what', '준이 편지를 숨긴다', '--who', 'jun', '--knows', 'jun', '--reveal', '003',
    );

    const unplaced: Outcome = await cli('chronology', 'scene', 'letter', '--name', 'hidden-letter');
    expect(unplaced.exitCode).not.toBe(0);
    expect(unplaced.text).toContain('--after <씬>');

    const early: Outcome = await cli('chronology', 'scene', 'letter', '--name', 'hidden-letter', '--after', '001');
    expect(early.exitCode).not.toBe(0);
    expect(early.text).toContain('003-letter에서 독자에게 밝히기로');

    const made: Outcome = await cli('chronology', 'scene', 'letter', '--name', 'hidden-letter', '--after', '003');
    expect(made.exitCode, made.text).toBe(0);
    expect(made.text).toContain('(회상)');
    expect(made.text).toContain('밝히는 씬: 003-letter');
    const chronology: string = read(chronologyFile);
    expect(chronology).toContain('aside: past');
    expect(chronology).toContain('years: 7');
    expect(chronology).not.toContain('준이 편지를 숨긴다');
  });

  it('refuses an unknown event, a taken name, and a day with no scene before it', async () => {
    const unknown: Outcome = await cli('chronology', 'scene', 'lighthouse');
    expect(unknown.exitCode).not.toBe(0);
    expect(unknown.text).toContain('연대기에 없는 사건입니다: lighthouse');

    const taken: Outcome = await cli('chronology', 'scene', 'post-office', '--name', 'letter');
    expect(taken.exitCode).not.toBe(0);
    expect(taken.text).toContain('--name');
    expect(read(chronologyFile)).toContain('post-office');
    const numbered: Outcome = await cli('chronology', 'scene', 'post-office', '--name', '007');
    expect(numbered.exitCode).not.toBe(0);
    expect(numbered.text).toContain('씬 이름에는 번호를 쓰지 않습니다');

    await cli('chronology', 'unplace', '001');
    await cli('chronology', 'unplace', '002');
    await cli('chronology', 'unplace', '003');
    const nowhere: Outcome = await cli('chronology', 'scene', 'post-office');
    expect(nowhere.exitCode).not.toBe(0);
    expect(nowhere.text).toContain('이 사건보다 이른 날에 놓인 씬이 없습니다');
    expect(existsSync(join(workspace, 'scene', '004-post-office.card'))).toBe(false);
  });
});
