import type { AiProviderId } from '@storyboard/story-contracts';

import {
  createApiKeySecretKey,
  type StoryboardSecretStorageLike,
} from '#settings/stores/SecretStore';

interface ApiKeyEnvironmentVariable {
  readonly providerId: AiProviderId;
  readonly variable: string;
}

const apiKeyEnvironmentVariables: readonly ApiKeyEnvironmentVariable[] = [
  { providerId: 'claude', variable: 'STORYBOARD_ANTHROPIC_KEY' },
];

interface EnvironmentSecretStorageDependencies {
  readonly fileStorage: StoryboardSecretStorageLike;
  readonly env: NodeJS.ProcessEnv;
}

class EnvironmentSecretStorage implements StoryboardSecretStorageLike {
  public readonly onDidChange?: StoryboardSecretStorageLike['onDidChange'];

  public constructor(private readonly dependencies: EnvironmentSecretStorageDependencies) {
    const { fileStorage } = dependencies;

    if (fileStorage.onDidChange) {
      this.onDidChange = fileStorage.onDidChange.bind(fileStorage);
    }
  }

  public readonly get = async (key: string): Promise<string | undefined> =>
    this.readEnvironmentApiKey(key) ?? (await this.dependencies.fileStorage.get(key));

  public readonly store = async (key: string, value: string): Promise<void> =>
    this.dependencies.fileStorage.store(key, value);

  public readonly delete = async (key: string): Promise<void> =>
    this.dependencies.fileStorage.delete(key);

  private readEnvironmentApiKey(key: string): string | undefined {
    const entry: ApiKeyEnvironmentVariable | undefined = apiKeyEnvironmentVariables.find(
      (candidate) => createApiKeySecretKey(candidate.providerId) === key,
    );
    const value: string | undefined =
      entry === undefined ? undefined : this.dependencies.env[entry.variable]?.trim();

    return value === undefined || value.length === 0 ? undefined : value;
  }
}

export function createEnvironmentSecretStorage(
  fileStorage: StoryboardSecretStorageLike,
  env: NodeJS.ProcessEnv = process.env,
): StoryboardSecretStorageLike {
  return new EnvironmentSecretStorage({ fileStorage, env });
}
