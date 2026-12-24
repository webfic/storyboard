import { afterEach, describe, expect, it, vi } from 'vitest';

import { DraftManager, type DraftManagerDependencies } from '../../../packages/story-app/src/drafts/draftManager';
import type { GenerateDraftRequest, GenerateDraftResult } from '@storyboard/story-drafts';
import { GenerateDraftUseCase } from '../../../packages/story-app/src/drafts/generateDraftUseCase';
import { ReviseAfterGenerateGate } from '../../../packages/story-app/src/drafts/reviseAfterGenerateGate';
import { UsageMeter } from '@storyboard/story-ai';
import { NodeUri } from '@storyboard/story-model';
import type { StoryUri } from '@storyboard/story-format';

const sceneUri: StoryUri = NodeUri.file('/ws/scene/01-first.card');
const draftUri: StoryUri = NodeUri.file('/ws/draft/01-first.md');
const revision = { passed: true, revisionCount: 1, remainingBlocking: 0, cancelled: false };

function createManager(generation: GenerateDraftResult, events: string[]): DraftManager {
  vi.spyOn(GenerateDraftUseCase.prototype, 'execute').mockImplementation(
    async (request: GenerateDraftRequest) => {
      events.push(`generate ${Object.keys(request).sort().join(',')}`);
      if (generation.kind === 'generated') {
        await request.onDraftSaved?.(generation, () => events.push('checks sent'));
      }
      return generation;
    },
  );
  vi.spyOn(ReviseAfterGenerateGate.prototype, 'maybeRunAfterGenerate').mockImplementation(
    async (uri: StoryUri, hooks: { shouldCancel?: () => boolean; onChecksSent?: () => void }) => {
      events.push(`revise ${uri.path} cancel=${String(hooks.shouldCancel?.())}`);
      hooks.onChecksSent?.();
      return revision;
    },
  );

  return new DraftManager({
    stores: {},
    scenes: {},
    memoryStores: {},
    memory: {},
    aiGateway: { usage: new UsageMeter() },
    fileSystem: {},
    configBridge: { getSeed: () => undefined },
  } as unknown as DraftManagerDependencies);
}

describe('DraftManager.generateAndRevise', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the new draft, then reviews it with the same cancel signal', async () => {
    const events: string[] = [];
    const manager = createManager(
      { ok: true, kind: 'generated', draftUri, warnings: [] },
      events,
    );

    const result = await manager.generateAndRevise({
      sceneUri,
      force: true,
      isReviseAllowed: true,
      shouldCancel: () => false,
      onDraftReady: (draft) => {
        events.push(`ready ${draft.draftUri.path}`);
      },
    });

    expect(events).toEqual([
      'generate force,onDraftSaved,reviseFollows,sceneUri,shouldCancel',
      'ready /ws/draft/01-first.md',
      'revise /ws/scene/01-first.card cancel=false',
      'checks sent',
    ]);
    expect(result.revision).toBe(revision);
    expect(result.usage).toEqual([]);
  });

  it('does not review when the caller declines', async () => {
    const events: string[] = [];
    const manager = createManager(
      { ok: true, kind: 'generated', draftUri, warnings: [] },
      events,
    );

    const result = await manager.generateAndRevise({ sceneUri, isReviseAllowed: false });

    expect(events).toEqual(['generate onDraftSaved,sceneUri']);
    expect(result.revision).toBeUndefined();
  });

  it('shows a cached draft without reviewing it again', async () => {
    const events: string[] = [];
    const manager = createManager({ ok: true, kind: 'cache_hit', draftUri }, events);

    const result = await manager.generateAndRevise({
      sceneUri,
      isReviseAllowed: true,
      onDraftReady: () => {
        events.push('ready');
      },
    });

    expect(events).toEqual(['generate onDraftSaved,reviseFollows,sceneUri', 'ready']);
    expect(result.revision).toBeUndefined();
  });

  it('neither shows nor reviews a failed generation', async () => {
    const events: string[] = [];
    const manager = createManager({ ok: false, kind: 'failed', message: '실패' }, events);

    const result = await manager.generateAndRevise({
      sceneUri,
      isReviseAllowed: true,
      onDraftReady: () => {
        events.push('ready');
      },
    });

    expect(events).toEqual(['generate onDraftSaved,reviseFollows,sceneUri']);
    expect(result.generation.ok).toBe(false);
  });
});
