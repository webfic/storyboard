import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CommandDispatcher, type DispatchDependencies, type DispatchResult } from '@/commands/commandDispatcher';

const silentLogger = { info: () => undefined, warn: () => undefined, error: () => undefined, show: () => undefined };
const jun: string = '3f9a2c1e-6b0d-4e7a-9c11-0d2f5a8b7e44';

describe('project upgrade (#333)', () => {
  let workspace: string;

  const write = (path: string, text: string): void => {
    mkdirSync(join(workspace, path, '..'), { recursive: true });
    writeFileSync(join(workspace, path), text);
  };
  const read = (path: string): string => readFileSync(join(workspace, path), 'utf8');
  const run = (argv: readonly string[], extra: Partial<DispatchDependencies> = {}): Promise<DispatchResult> =>
    new CommandDispatcher({
      cwd: workspace,
      version: '0.0.0-test',
      isInteractive: false,
      createLogger: () => silentLogger,
      ...extra,
    } as DispatchDependencies).dispatch(argv);

  beforeEach(async () => {
    workspace = mkdtempSync(join(tmpdir(), 'storyboard-upgrade-'));
    await run(['init', '--title', '옮길 작품']);
    write('.storyboard/project.json', read('.storyboard/project.json').replace('"version": "2.1"', '"version": "2.0.0"'));
    write(
      'scene/001-harbor.card/beats.yaml',
      [
        '- text: 준이 항구에 선다.',
        `  cast: [${jun}]`,
        '  time: 밤 11시 50분, 막배 뒤',
        '- text: 배가 떠난다.',
        '- text: 준이 걷는다.',
        '  time: 밤 12시 10분',
        '  break: true',
        '- text: 준이 기다린다.',
        '  time: 한참 동안',
        '- text: 노을이 진다.',
        '  time: 해 질 녘, 오후 6시 반',
        '',
      ].join('\n'),
    );
    write('scene/002-quiet.card/beats.yaml', '- {text: 아무 시각도 없다.}\n');
  });

  afterEach(() => rmSync(workspace, { recursive: true, force: true }));

  it('refuses to open the work before the upgrade and names the command', async () => {
    const refused: Promise<DispatchResult> = run(['scene', 'list', '--json']);
    await expect(refused).rejects.toThrow(/storyboard project upgrade/);

    const doctor: DispatchResult = await run(['doctor', '--json']);
    expect(doctor.stdout).toContain('storyboard project upgrade');
  });

  it('shows every time and its value, and writes nothing without a confirmation', async () => {
    const project: string = read('.storyboard/project.json');
    const beats: string = read('scene/001-harbor.card/beats.yaml');

    for (const argv of [['project', 'upgrade'], ['project', 'upgrade', '--dry-run'], ['project', 'upgrade', '--json']]) {
      const shown: DispatchResult = await run(argv);
      expect(shown.exitCode).toBe(0);
      expect(shown.stdout).toContain('비트 1: «밤 11시 50분, 막배 뒤» → 1일째 밤 11시 50분 · 덧말 «막배 뒤»');
      expect(shown.stdout).toContain('비트 3: «밤 12시 10분» → 2일째 밤 12시 10분');
      expect(shown.stdout).toContain('비트 4: «한참 동안» → 시각으로 읽지 못해 덧말로 남깁니다 (2일째)');
      expect(read('.storyboard/project.json')).toBe(project);
      expect(read('scene/001-harbor.card/beats.yaml')).toBe(beats);
    }
  });

  it('names the command that marks a beat whose words read like a flashback, and marks nothing itself', async () => {
    write('scene/002-quiet.card/beats.yaml', '- {text: 눈이 온다., time: 칠 년 전 겨울 오후 5시}\n');

    const upgraded: DispatchResult = await run(['project', 'upgrade', '--yes']);

    expect(upgraded.stdout).toContain('  storyboard scene set 002-quiet --beat 1 --aside past');
    expect(upgraded.stdout).not.toContain('scene set 001-harbor');
    expect(read('scene/002-quiet.card/beats.yaml')).not.toContain('aside');
  });

  it('writes the values and the version once confirmed, and leaves the rest of every file alone', async () => {
    const before: string = read('.storyboard/project.json');
    const upgraded: DispatchResult = await run(['project', 'upgrade', '--yes']);

    expect(upgraded.stdout).toContain('2.1 형식으로 바꿨습니다.');
    expect(upgraded.stdout).toContain('시각을 적는 말이 달라지는 씬: 001-harbor');
    expect(read('.storyboard/project.json')).toBe(before.replace('"2.0.0"', '"2.1"'));
    expect(read('scene/002-quiet.card/beats.yaml')).toBe('- {text: 아무 시각도 없다.}\n');
    expect(read('scene/001-harbor.card/beats.yaml')).toBe(
      [
        '- text: 준이 항구에 선다.',
        `  cast: [${jun}]`,
        "  time: {day: 1, clock: '23:50', note: 막배 뒤, from: author}",
        '- text: 배가 떠난다.',
        '- text: 준이 걷는다.',
        "  time: {day: 2, clock: '00:10', from: author}",
        '  break: true',
        '- text: 준이 기다린다.',
        '  time: {day: 2, note: 한참 동안, from: author}',
        '- text: 노을이 진다.',
        "  time: {day: 2, clock: '18:30', note: 해 질 녘, from: author}",
        '',
      ].join('\n'),
    );

    const again: DispatchResult = await run(['project', 'upgrade', '--yes']);
    expect(again.stdout).toContain('이미 2.1 형식입니다.');
  });

  it('finishes an upgrade that stopped halfway', async () => {
    await run(['project', 'upgrade', '--yes']);
    const beats: string = read('scene/001-harbor.card/beats.yaml');
    write('.storyboard/project.json', read('.storyboard/project.json').replace('"2.1"', '"2.0.0"'));

    const resumed: DispatchResult = await run(['project', 'upgrade', '--yes']);

    expect(resumed.stdout).toContain('형식 버전만 바꿉니다');
    expect(read('.storyboard/project.json')).toContain('"2.1"');
    expect(read('scene/001-harbor.card/beats.yaml')).toBe(beats);
  });

  it('changes nothing when a beats file cannot be read', async () => {
    write('scene/003-broken.card/beats.yaml', '- text: [열린 괄호\n');
    const project: string = read('.storyboard/project.json');

    const refused: DispatchResult = await run(['project', 'upgrade', '--yes']);

    expect(refused.exitCode).toBe(1);
    expect(`${refused.stdout}${refused.stderr}`).toContain('아무것도 바꾸지 않습니다');
    expect(`${refused.stdout}${refused.stderr}`).toContain('003-broken');
    expect(read('.storyboard/project.json')).toBe(project);
  });

  it('refuses a folder that is no workspace', async () => {
    rmSync(join(workspace, '.storyboard'), { recursive: true, force: true });

    const refused: DispatchResult = await run(['project', 'upgrade', '--yes']);

    expect(refused.exitCode).toBe(1);
    expect(existsSync(join(workspace, '.storyboard'))).toBe(false);
  });
});
