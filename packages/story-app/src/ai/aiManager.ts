import {
  type AiGateway,
  ChatGptLoginFlow,
  ChatGptProvider,
  type FetchLike,
} from '@storyboard/story-ai';
import {
  AiProviderError,
  unknownProviderMessage,
  type AiConnectionResult,
  type AiGenerateRequest,
  type AiGenerateResponse,
  type AiProviderId,
  type AiProviderStatus,
  type AiStreamChunk,
} from '@storyboard/story-contracts';
import type { ILoginCallbackServer } from '@storyboard/story-host';
import type { ConfigBridge, SecretStore } from '@storyboard/story-settings';

export interface AiManagerDependencies {
  readonly aiGateway: AiGateway;
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
  readonly loginCallbackServer?: ILoginCallbackServer;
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
    const { secretStore, loginCallbackServer } = this.dependencies;
    if (loginCallbackServer === undefined) {
      const providerId: AiProviderId = AiManager.chatGptProviderId;
      throw new AiProviderError('provider-not-enabled', providerId, unknownProviderMessage(providerId));
    }

    return new ChatGptLoginFlow({ secretStore, callbackServer: loginCallbackServer, ...options });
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
}
