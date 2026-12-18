import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

import { StoryboardApplication, type ChronologyBoardResult } from '@storyboard/story-app';
import type { ChronologyBoard, ChronologyBoardDay } from '@storyboard/story-contracts';
import { NodeUri } from '@storyboard/story-model';
import { NodeFileSystem, NodeSqlDatabaseHost, NodeWorkspaceLocator } from '@storyboard/story-host-node';
import { ConfigBridge, SecretStore } from '@storyboard/story-settings';
import { CommandDispatcher, type DispatchDependencies } from '@/commands/commandDispatcher';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

let home: string;
let workspace: string;
let application: StoryboardApplication;

function deps(): DispatchDependencies {
  return { version: '0.0.0', cwd: workspace, isInteractive: false, createLogger: () => silentLogger };
}

async function cli(...args: string[]): Promise<number> {
  return (await new CommandDispatcher(deps()).dispatch([...args, '--json'])).exitCode;
}

async function showText(): Promise<string> {
  const result = await new CommandDispatcher(deps()).dispatch(['chronology', 'show', '--json']);
  return (JSON.parse(result.stdout) as { message: string }).message;
}

function createApplication(): StoryboardApplication {
  return new StoryboardApplication(
    {
      fileSystem: new NodeFileSystem(),
      workspaceLocator: new NodeWorkspaceLocator({ uri: NodeUri.file(workspace), name: 'ws' }),
      logger: silentLogger,
      secretStore: new SecretStore({
        get: async () => undefined,
        store: async () => undefined,
        delete: async () => undefined,
      }),
      configBridge: new ConfigBridge({
        getConfiguration: () => ({ get: <T>(_section: string, defaultValue: T): T => defaultValue }),
      }),
      sqlDatabaseHost: new NodeSqlDatabaseHost(),
    },
    { generator: 'storyboard@0.0.0-test' },
  );
}

async function writeScene(stem: string, cast: readonly string[], beat: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', `id: ${stem}`, 'characters:', ...cast.map((id) => `  - ${id}`), 'beats:', `  - ${beat}`, ''].join('\n'),
  );
}

async function board(): Promise<ChronologyBoard> {
  const made: ChronologyBoardResult = await application.chronology.board.make(NodeUri.file(workspace));
  if (!made.ok) {
    throw new Error(made.message);
  }
  return made.board;
}

function dayOf(days: readonly ChronologyBoardDay[], label: string): ChronologyBoardDay {
  const day: ChronologyBoardDay | undefined = days.find((candidate) => candidate.label === label);
  if (day === undefined) {
    throw new Error(`no day ${label}: ${days.map((candidate) => candidate.label).join(', ')}`);
  }
  return day;
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-board-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-board-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  expect(await cli('init', '--title', '표 시험', '--genre', '미스터리')).toBe(0);
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  await cli('card', 'create', 'character', '우체부', '--name', '준', '--id', 'jun');
  await cli('card', 'create', 'background', '바닷가 항구', '--name', '항구', '--id', 'harbor');
  await writeScene('001-harbor', ['hana'], '하나가 항구에 선다');
  await writeScene('002-station', ['hana'], '하나가 역에 내린다');
  await writeScene('003-letter', ['jun'], '준이 편지를 건넨다');
  await writeScene('004-ending', ['hana', 'jun'], '둘이 다시 만난다');
  application = createApplication();
});

afterEach(() => {
  application.dispose();
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('the chronology board for VS Code (#339 step 13)', () => {
  it('says there is no chronology and lists every scene as unplaced', async () => {
    const empty: ChronologyBoard = await board();

    expect(empty.exists).toBe(false);
    expect(empty.days).toEqual([]);
    expect(empty.unplaced.map(({ stem }) => stem)).toEqual(['001-harbor', '002-station', '003-letter', '004-ending']);
    expect(empty.unplaced[0]?.path).toBe('scene/001-harbor.card/card.yaml');
    expect(empty.chronologyPath).toBe('.storyboard/chronology.yaml');
  });

  it('groups scenes and events by day, with the people, places and files to open', async () => {
    await cli('chronology', 'place', '001', '1');
    await cli('chronology', 'place', '002', '3');
    await cli('chronology', 'place', '003', '2');
    expect(
      await cli('chronology', 'event', 'add', 'post-office', '--when', '2일째 아침', '--what', '준이 우체국에서 소포를 찾는다', '--who', 'jun', '--place', 'harbor'),
    ).toBe(0);

    const placed: ChronologyBoard = await board();

    expect(placed.exists).toBe(true);
    expect(placed.days.map(({ label }) => label)).toEqual(['1일째', '2일째', '3일째']);
    const [errand, letter] = dayOf(placed.days, '2일째').items;
    expect(errand).toMatchObject({
      kind: 'event',
      id: 'post-office',
      title: '준이 우체국에서 소포를 찾는다',
      time: '아침',
      place: { name: '항구', path: 'background/harbor.card/card.yaml' },
      isFlashback: false,
      isAgent: false,
    });
    expect(errand?.path).toBeUndefined();
    expect(letter).toMatchObject({ kind: 'scene', id: '003-letter', time: '때 모름', path: 'scene/003-letter.card/card.yaml' });
    expect(dayOf(placed.days, '1일째').items[0]).toMatchObject({ id: '001-harbor', time: '' });
    expect(await showText()).toContain('씬 003-letter «letter» — 때 모름 · 준');
    expect(placed.people.map(({ name, path }) => `${name} ${path}`)).toEqual([
      '하나 character/hana.card/card.yaml',
      '준 character/jun.card/card.yaml',
    ]);
    expect(errand?.who).toEqual([placed.people[1]?.id]);
    expect(placed.unplaced.map(({ stem }) => stem)).toEqual(['004-ending']);
    expect(placed.findings).toHaveLength(1);
    expect(placed.findings[0]).toMatchObject({ isConflict: true });
    expect(placed.findings[0]?.message).toContain('003-letter이(가) 앞 씬 002-station보다 이른 때입니다');
  });

  it('marks a flashback and keeps the frame of the calendar', async () => {
    await cli('chronology', 'place', '001', '1');
    await cli('chronology', 'place', '002', '7년 전', '--past');
    expect(await cli('chronology', 'set', '--day-one', '봄 축제 첫날')).toBe(0);

    const framed: ChronologyBoard = await board();

    expect(framed.dayOne).toBe('봄 축제 첫날');
    expect(framed.days.map(({ label }) => label)).toEqual(['7년 전', '1일째']);
    expect(dayOf(framed.days, '7년 전').items[0]).toMatchObject({ id: '002-station', isFlashback: true });
  });

  it('passes on a chronology it cannot read', async () => {
    mkdirSync(join(workspace, '.storyboard'), { recursive: true });
    writeFileSync(join(workspace, '.storyboard', 'chronology.yaml'), 'scenes: [not, a, list, of, placements\n');

    const made: ChronologyBoardResult = await application.chronology.board.make(NodeUri.file(workspace));

    expect(made.ok).toBe(false);
  });
});
