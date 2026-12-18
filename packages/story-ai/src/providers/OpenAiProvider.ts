import OpenAI from 'openai';

import { aiGenerateResponseWithUsage } from '#ai/rules/cost';
import {
  AiProviderError,
  type AiGenerateRequest,
  type AiGenerateResponse,
  type AiMessage,
  type ReasoningEffort,
  type AiProvider,
  type AiProviderId,
  type AiUsage,
  acceptsReasoningEffort,
  acceptsTemperature,
  connectionCheckFailedMessage,
  generationFailedMessage,
  getProviderDisplayName,
  missingApiKeyMessage,
  missingModelMessage,
} from '@storyboard/story-contracts';
import { requestOptionsOf, type AiRequestOptions } from '#ai/providers/requestDeadline';
import { generationFailureCodeOf } from '#ai/providers/transportFailure';
import {
  registerProviderFactory,
  resolveApiKeyProviderOptions,
} from '#ai/providers/providerFactory';

interface OpenAiModelsLike {
  readonly list: () => Promise<unknown>;
}

interface OpenAiChatCompletionsLike {
  readonly create: (
    request: OpenAiChatCompletionRequest,
    options?: AiRequestOptions,
  ) => Promise<OpenAiChatCompletionResponse>;
}

export interface OpenAiClientLike {
  readonly models: OpenAiModelsLike;
  readonly chat: {
    readonly completions: OpenAiChatCompletionsLike;
  };
}

export interface OpenAiProviderOptions {
  readonly apiKey: string | undefined;
  readonly model: string | undefined;
  readonly createClient?: (apiKey: string) => OpenAiClientLike;
  readonly runsInBrowser?: boolean;
}

interface OpenAiChatCompletionRequest {
  readonly model: string;
  readonly messages: readonly AiMessage[];
  readonly temperature?: number;
  readonly max_tokens?: number;
  readonly max_completion_tokens?: number;
  readonly reasoning_effort?: ReasoningEffort;
  readonly seed?: number;
}

export interface OpenAiChatCompletionResponse {
  readonly choices: ReadonlyArray<{
    readonly message?: {
      readonly content?: string | null;
    };
    readonly finish_reason?: string | null;
  }>;
  readonly usage?: {
    readonly prompt_tokens?: number;
    readonly completion_tokens?: number;
  };
}

export class OpenAiProvider implements AiProvider {
  public readonly id: AiProviderId = 'openai';
  public readonly displayName: string = getProviderDisplayName('openai');
  private readonly client: OpenAiClientLike;
  private readonly model: string;

  public constructor(options: OpenAiProviderOptions) {
    const apiKey: string | undefined = options.apiKey?.trim();
    const model: string | undefined = options.model?.trim();

    if (!apiKey) {
      throw new AiProviderError(
        'missing-api-key',
        this.id,
        missingApiKeyMessage(this.id),
      );
    }

    if (!model) {
      throw new AiProviderError('missing-model', this.id, missingModelMessage(this.id));
    }

    this.model = model;
    this.client =
      options.createClient?.(apiKey) ??
      createDefaultOpenAiClient(apiKey, { runsInBrowser: options.runsInBrowser === true });
  }

  public async checkConnection(): Promise<boolean> {
    try {
      await this.client.models.list();
      return true;
    } catch (error) {
      throw new AiProviderError(
        'connection-failed',
        this.id,
        connectionCheckFailedMessage(this.id, error),
        error,
      );
    }
  }

  public async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const isReasoningEffortSent: boolean =
      request.reasoningEffort !== undefined && acceptsReasoningEffort(this.id, this.model);
    const isTemperatureSent: boolean =
      acceptsTemperature(this.id, this.model) && !isReasoningEffortSent;

    try {
      const response: OpenAiChatCompletionResponse = await this.client.chat.completions.create({
        model: this.model,
        messages: request.messages.map(({ role, content }) => ({ role, content })),
        temperature: isTemperatureSent ? request.temperature : undefined,
        max_completion_tokens: request.maxTokens,
        ...(request.seed === undefined ? {} : { seed: request.seed }),
        ...(isReasoningEffortSent ? { reasoning_effort: request.reasoningEffort } : {}),
      }, requestOptionsOf(request));

      const text: string = response.choices[0]?.message?.content ?? '';
      const usage: AiUsage | undefined = usageFromOpenAiResponse(response);
      return aiGenerateResponseWithUsage({
        providerId: this.id,
        model: this.model,
        text,
        usage,
        isTruncated: response.choices[0]?.finish_reason === 'length',
        stopReason: response.choices[0]?.finish_reason,
      });
    } catch (error) {
      throw new AiProviderError(
        generationFailureCodeOf(error),
        this.id,
        generationFailedMessage(this.id, error),
        error,
      );
    }
  }
}

function usageFromOpenAiResponse(response: OpenAiChatCompletionResponse): AiUsage | undefined {
  const usage: OpenAiChatCompletionResponse['usage'] = response.usage;
  if (!usage) {
    return undefined;
  }

  return {
    inputTokens: usage.prompt_tokens ?? 0,
    outputTokens: usage.completion_tokens ?? 0,
  };
}

function createDefaultOpenAiClient(
  apiKey: string,
  { runsInBrowser }: { readonly runsInBrowser: boolean },
): OpenAiClientLike {
  const client: OpenAI = new OpenAI({ apiKey, dangerouslyAllowBrowser: runsInBrowser });

  return {
    models: {
      list: async (): Promise<unknown> => client.models.list(),
    },
    chat: {
      completions: {
        create: async (request, options): Promise<OpenAiChatCompletionResponse> =>
          client.chat.completions.create({ ...request, messages: [...request.messages] }, options),
      },
    },
  };
}

registerProviderFactory(
  'openai',
  async (context) =>
    new OpenAiProvider({
      ...(await resolveApiKeyProviderOptions('openai', context)),
      createClient: context.clients.createOpenAiClient,
      runsInBrowser: context.runsInBrowser,
    }),
);
