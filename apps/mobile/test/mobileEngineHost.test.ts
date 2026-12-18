import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { SqliteWasmDatabaseHost } from '@storyboard/story-host-web';
import { describe, expect, it, vi } from 'vitest';

import type { HostRequest, OpenWorkDescription, WorkerToPageMessage } from '@/shared/hostMessages';
import { MobileEngineHost } from '@/worker/mobileEngineHost';
import { WorkShelf } from '@/worker/workShelf';

import { MemoryOpfsDirectory } from '../../../tests/packages/stubs/memoryOpfs';

const protocolVersion: string = '1.0.0';

interface HostUnderTest {
  readonly host: MobileEngineHost;
  readonly posted: WorkerToPageMessage[];
  readonly ask: (request: HostRequest) => Promise<unknown>;
  readonly callScreen: (method: string, payload: unknown) => Promise<unknown>;
}

async function createHost(): Promise<HostUnderTest> {
  const sqlite3 = await sqlite3InitModule();
  const posted: WorkerToPageMessage[] = [];
  const host: MobileEngineHost = new MobileEngineHost({
    root: new MemoryOpfsDirectory(),
    sqlDatabaseHost: new SqliteWasmDatabaseHost(() => new sqlite3.oo1.DB(':memory:')),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), show: vi.fn() },
    generator: 'storyboard-mobile@test',
    postToPage: (message: WorkerToPageMessage): void => void posted.push(message),
  });
  let nextId: number = 0;

  const ask = async (request: HostRequest): Promise<unknown> => {
    nextId += 1;
    const requestId: string = `request-${nextId}`;
    host.receive({ channel: 'host', requestId, request });
    await vi.waitFor(() => expect(posted.some((message) => message.channel === 'host-answer' && message.requestId === requestId)).toBe(true));
    const answer = posted.find((message) => message.channel === 'host-answer' && message.requestId === requestId);
    if (answer?.channel === 'host-answer' && answer.error !== undefined) {
      throw new Error(answer.error);
    }
    return answer?.channel === 'host-answer' ? answer.answer : undefined;
  };

  const callScreen = async (method: string, payload: unknown): Promise<unknown> => {
    nextId += 1;
    const id: string = `screen-${nextId}`;
    host.receive({ channel: 'screen', message: { protocolVersion, type: 'request', id, method, payload } });
    const isAnswer = (message: WorkerToPageMessage): boolean =>
      message.channel === 'screen' && (message.message as { id?: string }).id === id;
    await vi.waitFor(() => expect(posted.some(isAnswer)).toBe(true), { timeout: 10000 });
    const answer = posted.find(isAnswer);
    return answer?.channel === 'screen' ? answer.message : undefined;
  };

  return { host, posted, ask, callScreen };
}

describe('WorkShelf', () => {
  it('turns a title into a folder name a phone file system accepts', () => {
    expect(WorkShelf.folderNameOf('  달빛 서점: 첫 밤 ')).toBe('달빛-서점-첫-밤');
    expect(WorkShelf.folderNameOf('...')).toBe('work');
  });
});

describe('MobileEngineHost', () => {
  it('opens no work at first and lists an empty shelf', async () => {
    const { ask } = await createHost();

    expect(await ask({ kind: 'open-work', folder: null })).toBeNull();
    expect(await ask({ kind: 'list-works' })).toEqual([]);
  });

  it('makes a folder, asks for setup, creates the work and reopens it as a work', async () => {
    const { ask, callScreen, posted } = await createHost();

    const folder = (await ask({ kind: 'create-work-folder', name: '달빛 서점' })) as string;
    expect(folder).toBe('달빛-서점');
    expect(await ask({ kind: 'create-work-folder', name: '달빛 서점' })).toBe('달빛-서점-2');
    expect(await ask({ kind: 'open-work', folder })).toEqual({ folder, title: folder, needsSetup: true });

    const created = (await callScreen('workspace.create', { name: '달빛 서점', genre: '드라마' })) as {
      ok: boolean;
      payload?: { name: string };
    };
    expect(created).toMatchObject({ ok: true, payload: { name: '달빛 서점' } });

    await vi.waitFor(() => expect(posted.some((message) => message.channel === 'work-changed')).toBe(true), { timeout: 10000 });
    const changed = posted.find((message) => message.channel === 'work-changed');
    const work: OpenWorkDescription | null = changed?.channel === 'work-changed' ? changed.work : null;
    expect(work).toEqual({ folder, title: '달빛 서점', needsSetup: false });
    expect(await ask({ kind: 'list-works' })).toEqual(['달빛-서점', '달빛-서점-2']);
  }, 30000);

  it('answers the screens through the engine once a work is open', async () => {
    const { ask, callScreen } = await createHost();
    const folder = (await ask({ kind: 'create-work-folder', name: '겨울' })) as string;
    await ask({ kind: 'open-work', folder });
    await callScreen('workspace.create', { name: '겨울' });
    await ask({ kind: 'open-work', folder });

    const listed = (await callScreen('scenes.list', {})) as { ok: boolean; payload?: { scenes: unknown[] } };

    expect(listed).toMatchObject({ ok: true, payload: { scenes: [] } });
  }, 30000);
});
