import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createEnvironmentSecretStorage } from '@storyboard/story-host-node';
import { createApiKeySecretKey, type StoryboardSecretStorageLike } from '../../../packages/story-settings/src/stores/SecretStore';

import { findCommand } from '@/commands/index';
import { createCliContainer, type CliContainer } from '@/container';

const anthropicKeyVariable: string = 'STORYBOARD_ANTHROPIC_KEY';
const claudeKey: string = createApiKeySecretKey('claude');
const silentLogger = { info: (): void => {}, warn: (): void => {}, error: (): void => {} };

function createMemoryStorage(initial: Record<string, string> = {}): StoryboardSecretStorageLike & {
  readonly entries: Map<string, string>;
} {
  const entries: Map<string, string> = new Map<string, string>(Object.entries(initial));

  return {
    entries,
    get: async (key: string): Promise<string | undefined> => entries.get(key),
    store: async (key: string, value: string): Promise<void> => {
      entries.set(key, value);
    },
    delete: async (key: string): Promise<void> => {
      entries.delete(key);
    },
  };
}

describe('environment secret storage', () => {
  it('reads the claude key from STORYBOARD_ANTHROPIC_KEY when the file has none', async () => {
    const storage: StoryboardSecretStorageLike = createEnvironmentSecretStorage(createMemoryStorage(), {
      [anthropicKeyVariable]: ' sk-from-env ',
    });

    expect(await storage.get(claudeKey)).toBe('sk-from-env');
  });

  it('falls back to the file when the variable is unset or blank', async () => {
    const file = createMemoryStorage({ [claudeKey]: 'sk-from-file' });

    expect(await createEnvironmentSecretStorage(file, {}).get(claudeKey)).toBe('sk-from-file');
    expect(
      await createEnvironmentSecretStorage(file, { [anthropicKeyVariable]: '  ' }).get(claudeKey),
    ).toBe('sk-from-file');
  });

  it('prefers the variable when both hold a key', async () => {
    const storage: StoryboardSecretStorageLike = createEnvironmentSecretStorage(
      createMemoryStorage({ [claudeKey]: 'sk-from-file' }),
      { [anthropicKeyVariable]: 'sk-from-env' },
    );

    expect(await storage.get(claudeKey)).toBe('sk-from-env');
  });

  it('leaves other secrets to the file and writes only to the file', async () => {
    const file = createMemoryStorage({ [createApiKeySecretKey('openai')]: 'sk-openai' });
    const storage: StoryboardSecretStorageLike = createEnvironmentSecretStorage(file, {
      [anthropicKeyVariable]: 'sk-from-env',
    });

    expect(await storage.get(createApiKeySecretKey('openai'))).toBe('sk-openai');

    await storage.store(claudeKey, 'sk-stored');
    expect(file.entries.get(claudeKey)).toBe('sk-stored');

    await storage.delete(claudeKey);
    expect(file.entries.has(claudeKey)).toBe(false);
    expect(await storage.get(claudeKey)).toBe('sk-from-env');
  });
});

describe('cli api key from the environment', () => {
  let home: string;
  let workspace: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'env-key-home-'));
    workspace = mkdtempSync(join(tmpdir(), 'env-key-ws-'));
    vi.stubEnv('STORYBOARD_HOME', home);
    vi.stubEnv(anthropicKeyVariable, 'sk-env-secret');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
    rmSync(workspace, { recursive: true, force: true });
  });

  it('finds the claude key with an empty home and never prints it', async () => {
    const container: CliContainer = createCliContainer({
      workspacePath: workspace,
      logger: silentLogger,
      canPrompt: false,
      version: '9.9.9',
    });

    expect(await container.settings.hasApiKey('claude')).toBe(true);

    const outcome = await findCommand('apikey show')?.execute({
      container,
      args: { path: ['apikey', 'show'], flags: {}, positionals: [] },
    });

    expect(outcome?.message).toContain('claude  저장됨');
    expect(outcome?.message).not.toContain('sk-env-secret');
  });
});
