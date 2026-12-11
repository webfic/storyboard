import {
  type AiGateway,
  ChatGptLoginFlow,
  ChatGptProvider,
  type FetchLike,
  type HiddenProviderConsentQuestion,
  killRunningCliChildren,
  requestHiddenProviderConsent,
} from '@storyboard/story-ai';
import type {
  AiConnectionResult,
  AiGenerateRequest,
  AiGenerateResponse,
  AiProviderId,
  AiProviderStatus,
  AiStreamChunk,
} from '@storyboard/story-contracts';
import type { ConfigBridge, SecretStore } from '@storyboard/story-settings';

export interface AiManagerDependencies {
  readonly aiGateway: AiGateway;
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
}

export interface ChatGptLoginOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly preferredPort?: number;
}

export class AiManager {
  private static readonly chatGptProviderId: AiProviderId = 'chatgpt';

  public constructor(private readonly dependencies: AiManagerDependencies) {}

  public listProviders(): Promise<AiProviderStatus[]> {
    return this.dependencies.aiGateway.registry.listProviders();
  }

  public checkConnection(providerId: AiProviderId): Promise<AiConnectionResult> {
    return this.dependencies.aiGateway.registry.checkConnection(providerId);
  }

  public generateWithProvider(
    providerId: AiProviderId,
    request: AiGenerateRequest,
    modelOverride?: string,
  ): Promise<AiGenerateResponse> {
    return this.dependencies.aiGateway.registry.generateWithProvider(
      providerId,
      request,
      modelOverride,
    );
  }

  public generateStreamWithProvider(
    providerId: AiProviderId,
    request: AiGenerateRequest,
    modelOverride?: string,
  ): AsyncIterable<AiStreamChunk> {
    return this.dependencies.aiGateway.registry.generateStreamWithProvider(
      providerId,
      request,
      modelOverride,
    );
  }

  public createChatGptLoginFlow(options: ChatGptLoginOptions): ChatGptLoginFlow {
    return new ChatGptLoginFlow({ secretStore: this.dependencies.secretStore, ...options });
  }

  public async createChatGptProvider(fetchImpl?: FetchLike): Promise<ChatGptProvider> {
    const { configBridge, secretStore } = this.dependencies;
    const providerId: AiProviderId = AiManager.chatGptProviderId;

    return new ChatGptProvider({
      model: configBridge.getProviderConfig(providerId).model,
      connection: await secretStore.getOAuthConnection(providerId),
      loadConnection: () => secretStore.getOAuthConnection(providerId),
      saveConnection: (connection) => secretStore.setOAuthConnection(providerId, connection),
      ...(fetchImpl === undefined ? {} : { fetch: fetchImpl }),
    });
  }

  public requestHiddenProviderConsent(
    ask: (question: HiddenProviderConsentQuestion) => Promise<boolean>,
  ): Promise<void> {
    return requestHiddenProviderConsent(this.dependencies.configBridge, ask);
  }

  public killRunningCliChildren(): void {
    killRunningCliChildren();
  }
}
