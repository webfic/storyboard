import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MockAiProvider } from '../../../packages/story-ai/src/providers/MockAiProvider';
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  TraceCallRecord,
  TraceRunHeader,
} from '@storyboard/story-contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeCardBundleFromYaml } from './fixtures/cardBundles';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

import { CommandDispatcher } from '@/commands/commandDispatcher';
import type { DispatchResult } from '@/commands/dispatchContract';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

const reviewTasks: readonly string[] = ['continuityCheck', 'draftConsistency', 'draftCritique'];
const attributionTask: string = 'sceneDialogueAttribution';
const stateTask: string = 'storyStateUpdate';
const recordingTasks: readonly string[] = [attributionTask, stateTask];
const preparingTasks: readonly string[] = [
  'personaGeneration',
  'backgroundDescription',
  'backgroundFactConflicts',
];
const answerDelayMs: number = 20;
const overlapWaitLimitMs: number = 3_000;

interface CallMoment {
  readonly task: string;
  readonly moment: 'sent' | 'answered';
}

const realGenerate: (request: AiGenerateRequest) => Promise<AiGenerateResponse> = MockAiProvider.prototype.generate;

let home: string;
let workspace: string;
let moments: CallMoment[];
let tasksSentBeforeAnswer: Readonly<Record<string, readonly string[]>>;

function holdAnswersUntilSent(
  heldTasks: readonly string[],
  sentTasks: readonly string[],
): void {
  tasksSentBeforeAnswer = Object.fromEntries(heldTasks.map((task) => [task, sentTasks]));
}

async function waitUntilSentOrLimit(tasks: readonly string[]): Promise<void> {
  const givesUpAt: number = Date.now() + overlapWaitLimitMs;

  while (tasks.some((task) => findMoment(task, 'sent') === -1) && Date.now() < givesUpAt) {
    await new Promise<void>((resolve) => setTimeout(resolve, answerDelayMs));
  }
}

async function dispatch(...args: string[]): Promise<DispatchResult> {
  return await new CommandDispatcher({
    version: '0.0.0',
    cwd: workspace,
    isInteractive: false,
    createLogger: () => silentLogger,
  }).dispatch(args);
}

function findMoment(task: string, moment: CallMoment['moment']): number {
  return moments.findIndex((entry) => entry.task === task && entry.moment === moment);
}

function readTraceFolder<T>(runId: string, folder: string): T[] {
  const directory: string = join(workspace, '.storyboard', 'cache', 'traces', runId, folder);
  return readdirSync(directory).map((name) => JSON.parse(readFileSync(join(directory, name), 'utf8')) as T);
}

function listRunIds(): string[] {
  return readdirSync(join(workspace, '.storyboard', 'cache', 'traces')).filter((name) =>
    existsSync(join(workspace, '.storyboard', 'cache', 'traces', name, 'run.json')),
  );
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-overlap-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-overlap-ws-'));
  moments = [];
  tasksSentBeforeAnswer = {};
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(
    join(home, 'config.json'),
    JSON.stringify({ 'ai.provider.default': 'mock', 'revise.loop.afterGenerate': true, 'trace.enabled': true }),
  );

  await dispatch('init', '--title', '겹치기 시험', '--genre', '미스터리');
  writeCardBundleFromYaml(
    workspace,
    ['type: character', 'id: elia', 'name: 엘리아', 'role: main', 'description:', '  - 등대지기의 손녀다', ''].join('\n'),
  );
  writeCardBundleFromYaml(
    workspace,
    [
      'type: location',
      'id: lighthouse',
      'name: 등대',
      'description:',
      '  - 계단이 가파르다',
      '  - 불빛이 약하다',
      '',
    ].join('\n'),
  );
  await writeSceneBundleFromYaml(
    workspace,
    [
      'type: scene',
      'id: 001-opening',
      'characters:',
      '  - elia',
      'background: lighthouse',
      'beats:',
      '  - 엘리아가 등대에 오른다',
      '',
    ].join('\n'),
  );

  vi.spyOn(MockAiProvider.prototype, 'generate').mockImplementation(async function (
    this: MockAiProvider,
    request: AiGenerateRequest,
  ) {
    moments.push({ task: request.taskName, moment: 'sent' });
    const response: AiGenerateResponse = await realGenerate.call(this, request);
    await new Promise<void>((resolve) => setTimeout(resolve, answerDelayMs));
    await waitUntilSentOrLimit(tasksSentBeforeAnswer[request.taskName] ?? []);
    moments.push({ task: request.taskName, moment: 'answered' });
    return request.taskName === 'sceneSectionExpansion'
      ? { ...response, text: `${response.text}\n\n“여기는 참 조용하네요.”` }
      : response;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('draft generate with stages that run together', () => {
  it('asks about the characters and the background at once, and writes the skeleton after all of them', async () => {
    holdAnswersUntilSent(preparingTasks, preparingTasks);

    await dispatch('draft', 'generate', '001-opening', '--no-revise', '--json');

    const firstAnswered: number = Math.min(...preparingTasks.map((task) => findMoment(task, 'answered')));
    const lastAnswered: number = Math.max(...preparingTasks.map((task) => findMoment(task, 'answered')));
    for (const task of preparingTasks) {
      expect(findMoment(task, 'sent')).toBeGreaterThan(-1);
      expect(findMoment(task, 'sent')).toBeLessThan(firstAnswered);
    }
    expect(findMoment('sceneSkeleton', 'sent')).toBeGreaterThan(lastAnswered);
  });

  it('sends the first review checks before the recordings, and the recordings before a check answers', async () => {
    holdAnswersUntilSent(reviewTasks, recordingTasks);

    const result: DispatchResult = await dispatch('draft', 'generate', '001-opening', '--json');

    expect(result.exitCode).toBe(0);
    const lastCheckSent: number = Math.max(...reviewTasks.map((task) => findMoment(task, 'sent')));
    const firstCheckAnswered: number = Math.min(...reviewTasks.map((task) => findMoment(task, 'answered')));
    for (const task of reviewTasks) {
      expect(findMoment(task, 'sent')).toBeGreaterThan(-1);
    }
    for (const task of recordingTasks) {
      expect(findMoment(task, 'sent')).toBeGreaterThan(lastCheckSent);
      expect(findMoment(task, 'sent')).toBeLessThan(firstCheckAnswered);
    }
  });

  it('polishes the dialogue while the facts of the skeleton are read', async () => {
    holdAnswersUntilSent(['skeletonFacts'], ['sceneDialoguePolish']);

    await dispatch('draft', 'generate', '001-opening', '--json');

    expect(findMoment('skeletonFacts', 'sent')).toBeGreaterThan(findMoment('sceneSkeleton', 'answered'));
    expect(findMoment('sceneDialoguePolish', 'sent')).toBeLessThan(findMoment('skeletonFacts', 'answered'));
  });

  it('leaves one trace run whose calls stay under the stage that sent them', async () => {
    await dispatch('draft', 'generate', '001-opening', '--json');

    const [runId, ...otherRunIds] = listRunIds();
    expect(otherRunIds).toEqual([]);
    const header: TraceRunHeader = JSON.parse(
      readFileSync(join(workspace, '.storyboard', 'cache', 'traces', runId ?? '', 'run.json'), 'utf8'),
    ) as TraceRunHeader;
    expect(header).toMatchObject({ version: 2, kind: 'draft-generate', status: 'completed' });

    const stagesOf = (task: string): (string | undefined)[] => [
      ...new Set(
        readTraceFolder<TraceCallRecord>(runId ?? '', 'calls')
          .filter((call) => call.taskName === task)
          .map((call) => call.tag?.stage),
      ),
    ];
    expect(stagesOf('skeletonFacts')).toEqual(['draftSkeleton']);
    expect(stagesOf('sceneDialoguePolish')).toEqual(['polishDialogue']);
    expect(stagesOf(attributionTask)).toEqual(['attributeDialogue']);
    expect(stagesOf(stateTask)).toEqual(['updateStoryState']);
    for (const task of reviewTasks) {
      expect(stagesOf(task)).toEqual(['reviseLoop']);
    }
  });

  it('sends both recordings together when no review follows', async () => {
    holdAnswersUntilSent([attributionTask], [stateTask]);

    const result: DispatchResult = await dispatch('draft', 'generate', '001-opening', '--no-revise', '--json');

    expect(result.exitCode).toBe(0);
    expect(reviewTasks.map((task) => findMoment(task, 'sent'))).toEqual([-1, -1, -1]);
    expect(findMoment(stateTask, 'sent')).toBeGreaterThan(-1);
    expect(findMoment(stateTask, 'sent')).toBeLessThan(findMoment(attributionTask, 'answered'));
  });
});
