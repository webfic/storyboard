import OpenAI from 'openai';

import { aiGenerateResponseWithUsage } from '#ai/rules/cost';
import {
  AiProviderError,
  type AiGenerateRequest,
  type AiGenerateResponse,
  type AiProvider,
  type AiProviderId,
  acceptsTemperature,
  connectionCheckFailedMessage,
  generationFailedMessage,
  getProviderDisplayName,
  missingApiKeyMessage,
  missingModelMessage,
  providerCatalog,
  type AiUsage,
} from '@storyboard/story-contracts';
import {
  type OpenAiChatCompletionResponse,
  type OpenAiClientLike,
} from '#ai/providers/OpenAiProvider';
import { requestOptionsOf } from '#ai/providers/requestDeadline';
import { generationFailureCodeOf } from '#ai/providers/transportFailure';
import {
  registerProviderFactory,
  resolveApiKeyProviderOptions,
} from '#ai/providers/providerFactory';

export const grokApiBaseUrl: string = providerCatalog.grok.defaultBaseUrl;

export interface GrokProviderOptions {
  readonly apiKey: string | undefined;
  readonly model: string | undefined;
  readonly createClient?: (apiKey: string) => OpenAiClientLike;
  readonly runsInBrowser?: boolean;
}

export class GrokProvider implements AiProvider {
  public readonly id: AiProviderId = 'grok';
  public readonly displayName: string = getProviderDisplayName('grok');
  private readonly client: OpenAiClientLike;
  private readonly model: string;

  public constructor(options: GrokProviderOptions) {
    const apiKey: string | undefined = options.apiKey?.trim();
    const model: string | undefined = options.model?.trim();

    if (!apiKey) {
      throw new AiProviderError('missing-api-key', this.id, missingApiKeyMessage(this.id));
    }

    if (!model) {
      throw new AiProviderError('missing-model', this.id, missingModelMessage(this.id));
    }

    this.model = model;
    this.client =
      options.createClient?.(apiKey) ??
      createDefaultGrokClient(apiKey, { runsInBrowser: options.runsInBrowser === true });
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
    try {
      const response: OpenAiChatCompletionResponse = await this.client.chat.completions.create({
        model: this.model,
        messages: request.messages,
        temperature: acceptsTemperature(this.id, this.model) ? request.temperature : undefined,
        max_tokens: request.maxTokens,
        ...(request.seed === undefined ? {} : { seed: request.seed }),
      }, requestOptionsOf(request));

      const text: string = response.choices[0]?.message?.content ?? '';
      const usage: AiUsage | undefined = response.usage
        ? {
            inputTokens: response.usage.prompt_tokens ?? 0,
            outputTokens: response.usage.completion_tokens ?? 0,
          }
        : undefined;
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

function createDefaultGrokClient(
  apiKey: string,
  { runsInBrowser }: { readonly runsInBrowser: boolean },
): OpenAiClientLike {
  const client: OpenAI = new OpenAI({ apiKey, baseURL: grokApiBaseUrl, dangerouslyAllowBrowser: runsInBrowser });

  return {
    models: {
      list: async (): Promise<unknown> => client.models.list(),
    },
    chat: {
      completions: {
        create: async (request, options) =>
          client.chat.completions.create(
            {
              model: request.model,
              messages: [...request.messages],
              temperature: request.temperature,
              max_tokens: request.max_tokens,
              ...(request.seed === undefined ? {} : { seed: request.seed }),
            },
            options,
          ),
      },
    },
  };
}

registerProviderFactory(
  'grok',
  async (context) =>
    new GrokProvider({
      ...(await resolveApiKeyProviderOptions('grok', context)),
      createClient: context.clients.createGrokClient,
      runsInBrowser: context.runsInBrowser,
    }),
);
