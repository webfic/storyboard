import { describe, expect, it } from 'vitest';

import { aiProviderIds } from '@storyboard/story-contracts';
import { createAiProviderRegistry } from '@storyboard/story-ai';
import {
  createRegisteredProvider,
  type ProviderFactoryContext,
} from '../../../packages/story-ai/src/providers/providerFactory';

describe('provider factories', () => {
  it('registers a factory for every provider in the catalog once the registry is loaded', async () => {
    expect(typeof createAiProviderRegistry).toBe('function');
    const context: ProviderFactoryContext = {
      configBridge: { getProviderConfig: () => ({}) },
      secretStore: { getApiKey: async () => 'test-key', getOAuthConnection: async () => undefined },
      clients: {},
    } as unknown as ProviderFactoryContext;

    for (const providerId of aiProviderIds) {
      const failure: unknown = await createRegisteredProvider(providerId, context).then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(String(failure ?? ''), providerId).not.toContain('is not registered');
    }
  });
});
