import { legacyCards } from '../../../stubs/cards';
import { legacyScenesUnder, type StubSceneStates } from '../../../stubs/scenes';
import { stubSummaries } from '../../../stubs/summaries';
import { createSwitchedOffTraceRecorder } from '../../../stubs/traceRecorder';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  defaultCallLimits,
  type ContinuityIssueLike,
  type DraftCritiqueIssue,
  type StyleDirective,
} from '@storyboard/story-contracts';
import {
  NodeUri,
  getStoryboardProjectPaths,
} from '@storyboard/story-model';
import {
  serializeStoryStructure,
  createDraft,
  serializeDraft,
  type StoryUri,
  joinStoryPath,
} from '@storyboard/story-format';

const checkContinuityMock = vi.fn(
  async (body: string, factLines: readonly string[]): Promise<ContinuityIssueLike[]> => {
    void body;
    void factLines;
    return [];
  },
);
const critiqueDraftMock = vi.fn(async (input: unknown): Promise<DraftCritiqueIssue[]> => {
  void input;
  return [];
});

vi.mock('../../../../../../packages/story-ai/src/services/AiService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../../../packages/story-ai/src/services/AiService')>()),
  StoryboardAiService: class {
    checkContinuity = (
      body: string,
      factLines: readonly string[],
    ): Promise<ContinuityIssueLike[]> => checkContinuityMock(body, factLines);
    checkConsistency = async (): Promise<ContinuityIssueLike[]> => [];
    critiqueDraft = (input: unknown): Promise<DraftCritiqueIssue[]> => critiqueDraftMock(input);
    reviseDraftParagraphs = async (): Promise<undefined> => undefined;
    reviseDraft = async (): Promise<{ text: string; isTruncated: boolean }> => ({
      text: '',
      isTruncated: false,
    });
  },
}));

import { AiGateway } from '@storyboard/story-ai';
import { DraftHistoryArchiver, RevisionPlanRecorder, SceneNarrationResolver } from '@storyboard/story-drafts';
import { ReviseDraftUseCase } from '../../../../../../packages/story-app/src/drafts/reviseDraftUseCase';
import { StoryLedger } from '@storyboard/story-memory';
import { SceneContextReader } from '../../../../../../packages/story-app/src/memory/sceneContextReader';
import type { SceneChronologyReading } from '../../../../../../packages/story-app/src/chronology/sceneChronologyTeller';
import { ChapterOutlineStore } from '@storyboard/story-scenes';
import { ProjectRepository } from '@storyboard/story-planning';
import { NarratorCardRepository } from '@storyboard/story-cards';
import { type IFileSystem } from '@storyboard/story-host';

class InMemoryFileSystem implements IFileSystem {
  private readonly files = new Map<string, Uint8Array>();

  public put(path: string, content: string): void {
    this.files.set(path, new TextEncoder().encode(content));
  }

  public async readFile(uri: StoryUri): Promise<Uint8Array> {
    const content = this.files.get(uri.path);

    if (!content) {
      throw new Error(`File not found: ${uri.path}`);
    }

    return content;
  }

  public async writeFile(uri: StoryUri, content: Uint8Array): Promise<void> {
    this.files.set(uri.path, content);
  }

  public async createDirectory(): Promise<void> {
    return undefined;
  }

  public async exists(uri: StoryUri): Promise<boolean> {
    return this.files.has(uri.path);
  }

  public async listFileNames(uri: StoryUri): Promise<readonly string[]> {
    return (await this.readDirectory(uri)).map(([name]) => name);
  }

  public async readDirectory(uri: StoryUri): Promise<[string, { type: 'file' | 'directory' }][]> {
    const prefix = `${uri.path}/`;
    const names = new Set<string>();

    for (const path of this.files.keys()) {
      if (path.startsWith(prefix)) {
        const name = path.slice(prefix.length).split('/')[0];
        if (name) {
          names.add(name);
        }
      }
    }

    return [...names].map((name) => [
      name,
      { type: this.files.has(`${prefix}${name}`) ? 'file' : 'directory' },
    ]);
  }

  public async delete(uri: StoryUri): Promise<void> {
    this.files.delete(uri.path);
  }

  public async modifiedTime(): Promise<number> {
    return 0;
  }

  public async isRealPathInside(): Promise<boolean> {
    return true;
  }
}

const workspaceUri = NodeUri.file('/w');
const paths = getStoryboardProjectPaths(workspaceUri);

function sceneStates(): StubSceneStates {
  return new Map([
    ['01-dock', { statements: [{ facet: 'event', value: '다른 줄기의 사실' }] }],
    ['02-lamp', { statements: [{ facet: 'event', value: '등불 줄기의 사실' }] }],
  ]);
}

function threadedWorkspace(): InMemoryFileSystem {
  const fs = new InMemoryFileSystem();

  fs.put(
    '/w/.storyboard/project.json',
    JSON.stringify({
      version: '2.1',
      id: 'p',
      name: 'p',
      format: 'novel',
      language: 'ko',
      createdAt: '2026-09-07T00:00:00.000Z',
      editor: {},
      setting: {
        tags: [],
        prohibitions: [],
        styleConstraints: [],
        qualityCriteria: [],
        pov: 'third-omniscient',
      },
    }),
  );
  fs.put(
    '/w/.storyboard/structure.yaml',
    serializeStoryStructure({
      threads: [
        { id: 'ep1', title: '나룻배' },
        { id: 'ep2', title: '등불' },
      ],
      scenes: [],
    }),
  );
  fs.put(
    '/w/scene/01-dock.card',
    'type: scene\nid: 01-dock\nthread: ep1\nsummary: 나룻배가 떠난다.\n',
  );
  fs.put('/w/scene/02-lamp.card', 'type: scene\nid: 02-lamp\nthread: ep2\nsummary: 등불을 켠다.\n');
  fs.put(
    '/w/scene/03-alley.card',
    'type: scene\nid: 03-alley\nthread: ep2\nnarrator: hana\nsummary: 등불이 흔들린다.\n',
  );
  fs.put(
    '/w/narrator/hana.card',
    'type: narrator\nid: hana\nname: 하나\nperson: first\nknowledge: witnessed\nfocal: hana\n',
  );
  fs.put(
    '/w/draft/03-alley.md',
    serializeDraft(
      createDraft({
        sceneStem: '03-alley',
        format: 'novel',
        body: '등불이 흔들렸다.',
        generator: 'test',
        providerId: 'mock',
        model: 'mock-model',
      }),
    ),
  );

  return fs;
}

async function reviseAlleyScene(fs: InMemoryFileSystem): Promise<void> {
  const scenes = legacyScenesUnder(fs, paths.workspaceRoot, undefined, sceneStates());
  const cards = legacyCards(fs, { characterDirectory: paths.characterDirectory, backgroundDirectory: paths.backgroundDirectory, narratorDirectory: paths.narratorDirectory, joinPath: (base: never, ...segments: string[]) => joinStoryPath(base, ...segments) });
  const traceRecorder = createSwitchedOffTraceRecorder();
  const providerRegistry = {
    getTaskProvider: () => 'mock',
    getTaskAiConfig: () => ({ providerId: 'mock', model: 'mock-model' }),
  } as never;
  const useCase = new ReviseDraftUseCase({
    logger: { info: () => undefined, warn: () => undefined, error: () => undefined } as never,
    fileSystem: fs,
    configBridge: {
      getSceneGenerationTuning: () => ({}),
      getCallLimits: () => defaultCallLimits,
    } as never,
    generator: 'storyboard@0.0.0-test',
    project: new ProjectRepository(fs),
    scenes,
    sceneContext: new SceneContextReader(fs, cards, scenes, stubSummaries()),
    storyLedger: new StoryLedger({ scenes, cards }),
    sceneNarration: new SceneNarrationResolver({
      scenes,
      chapterOutlines: new ChapterOutlineStore({ fileSystem: fs, scenes, caches: {} as never }),
      narratorCards: new NarratorCardRepository(cards),
    }),
    aiGateway: new AiGateway({
      providerRegistry,
      usageSink: { record: async (): Promise<void> => undefined },
      logger: {} as never,
      traceRecorder,
      usageMeter: {} as never,
      usageLedger: {} as never,
      configBridge: {} as never,
      secretStore: {} as never,
    }),
    providerRegistry,
    traceRecorder,
    sceneCache: undefined as never,
    revisionPlanRecorder: new RevisionPlanRecorder({ fileSystem: fs, caches: {} as never }),
    draftHistoryArchiver: new DraftHistoryArchiver({
      scenes,
      fileSystem: fs,
    }),
    chronologyTeller: { tell: async (): Promise<SceneChronologyReading> => ({ kind: 'none' }) },
  });

  await useCase.execute({
    workspaceUri,
    paths,
    draftUri: NodeUri.file('/w/draft/03-alley.md'),
    sceneStem: '03-alley',
    maxIterations: 1,
    maxCompressionPercent: 50,
    reviseScoreThreshold: 0,
  });
}

describe('ReviseDraftUseCase thread scope', () => {
  beforeEach(() => {
    checkContinuityMock.mockClear();
    critiqueDraftMock.mockClear();
  });

  it('checks continuity against the story state of the scene thread, not another thread', async () => {
    await reviseAlleyScene(threadedWorkspace());

    const factLines = checkContinuityMock.mock.calls[0]?.[1] ?? [];

    expect(factLines.some((line) => line.includes('등불 줄기의 사실'))).toBe(true);
    expect(factLines.some((line) => line.includes('다른 줄기의 사실'))).toBe(false);
  });

  it('checks continuity against the card description and attributes of the scene characters (#237)', async () => {
    const fs = threadedWorkspace();
    fs.put(
      '/w/character/hana.card',
      ['type: character', 'id: hana', 'name: 하나', 'role: main', 'description:', '  - 항구 마을 서점 주인', 'attributes:', '  나이: 17', ''].join('\n'),
    );
    fs.put(
      '/w/scene/03-alley.card',
      'type: scene\nid: 03-alley\nthread: ep2\nnarrator: hana\nsummary: 하나가 든 등불이 흔들린다.\n',
    );

    await reviseAlleyScene(fs);

    const factLines = checkContinuityMock.mock.calls[0]?.[1] ?? [];

    expect(factLines).toEqual(expect.arrayContaining(['하나 — 설명: 항구 마을 서점 주인', '하나 — 속성: 나이=17']));
  });

  it('critiques with the narration the scene narrator card resolves to', async () => {
    await reviseAlleyScene(threadedWorkspace());

    const input = critiqueDraftMock.mock.calls[0]?.[0] as {
      readonly styleDirective: StyleDirective | undefined;
    };

    expect(input.styleDirective?.narration).toMatchObject({
      narratorId: 'hana',
      person: 'first',
      knowledge: 'witnessed',
      focal: 'hana',
    });
  });
});
