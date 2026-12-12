import { describe, expect, it, vi } from 'vitest';

const engineDispose = vi.hoisted(() => vi.fn(async (): Promise<void> => undefined));

vi.mock('@storyboard/story-app', async (importOriginal) => {
  const actual: typeof import('@storyboard/story-app') = await importOriginal();

  class FakeStoryboardApplication {
    public readonly logger = {};
    public readonly usageLedger = {};
    public readonly workspace = {
      checkFormat: async (): Promise<{ readonly ok: true }> => ({ ok: true }),
    };
    public readonly ai = {
      requestHiddenProviderConsent: async (): Promise<void> => undefined,
      killRunningCliChildren: (): void => undefined,
    };
    public readonly dispose = engineDispose;

    public async loadResourceOverrides(): Promise<{ readonly problems: readonly [] }> {
      return { problems: [] };
    }
  }

  return { ...actual, StoryboardApplication: FakeStoryboardApplication };
});

vi.mock('@/infrastructure/vscode/logger', () => ({
  OutputChannelLogger: class {
    public info(): void {}
    public warn(): void {}
    public error(): void {}
    public show(): void {}
    public dispose(): void {}
  },
}));

vi.mock('@/infrastructure/settings/storyboardHome', () => ({
  createStoryboardHomeStores: (): object => ({
    paths: { home: '/home/storyboard', configFile: '/home/storyboard/config.json' },
    workspaceConfigFile: undefined,
    configuration: { get: <T>(_section: string, defaultValue: T): T => defaultValue },
    secretStorage: {},
    onDidChangeConfiguration: (): { readonly dispose: () => void } => ({
      dispose: (): void => undefined,
    }),
    dispose: (): void => undefined,
  }),
}));

vi.mock('@/infrastructure/settings/migrateVscodeSettings', () => ({
  migrateVscodeSettingsToHome: async (): Promise<object> => ({
    movedSettings: [],
    movedApiKeys: [],
  }),
}));

vi.mock('@/presentation/providers/proposalReviewService', () => ({
  ProposalReviewService: class {
    public dispose(): void {}
  },
}));

vi.mock('@/presentation/providers/studioLauncher', () => ({
  StudioLauncher: class {
    public dispose(): void {}
  },
}));

import type * as vscode from 'vscode';

import { PlatformModule } from '@/bootstrap/modules/platformModule';

function createContext(): vscode.ExtensionContext {
  return {
    subscriptions: [],
    secrets: {},
    extension: { packageJSON: { version: '0.0.0-test' } },
  } as unknown as vscode.ExtensionContext;
}

describe('PlatformModule', () => {
  it('disposes the engine it built once when the extension is disposed', () => {
    const platform: PlatformModule = new PlatformModule();
    platform.initialize(createContext());

    platform.dispose();
    platform.dispose();

    expect(engineDispose).toHaveBeenCalledTimes(1);
  });
});
