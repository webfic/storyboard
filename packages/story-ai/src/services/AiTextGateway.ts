import type { AiProviderRegistry } from '#ai/providers/providerRegistry';
import {
  type AiGenerateResponse,
  type AiMessage,
  type UsageAttribution,
  type UsageRecord,
  type AiTaskName,
  isRetryableErrorCode,
  AiProviderError,
  emptyTruncatedResponseMessage,
  projectUsageAttribution,
  type PromptVariantId,
} from '@storyboard/story-contracts';
import { isAttributed } from '#ai/services/aiResponseCoercion';
import { selectPromptVariant } from '#ai/prompts/promptVariants';
import type {
  AiCallObservation,
  GenerateTextOptions,
  OnUsageRecordCallback,
  StoryboardAiServiceOptions,
} from '#ai/services/aiServiceTypes';
import type { TaskAiConfigResolved } from '@storyboard/story-settings';

const retryableCallAttemptLimit: number = 2;

function isEmptyTruncatedResponse(response: AiGenerateResponse): boolean {
  return response.isTruncated === true && response.text.trim().length === 0;
}

function isRetryableCall(error: unknown): boolean {
  return error instanceof AiProviderError && isRetryableErrorCode(error.code);
}

export class AiTextGateway {
  public constructor(
    private readonly registry: AiProviderRegistry,
    private readonly options: StoryboardAiServiceOptions,
  ) {}

  public async generate(
    taskName: AiTaskName,
    messages: readonly AiMessage[],
    options: GenerateTextOptions,
  ): Promise<AiGenerateResponse> {
    const response: AiGenerateResponse = await this.sendWithRetry(
      () => this.observeCall(taskName, messages, options, () => this.requestGeneration(taskName, messages, options)),
      retryableCallAttemptLimit,
      options.signal,
    );

    this.emitUsageIfNeeded(taskName, response, options.attribution);
    if (isEmptyTruncatedResponse(response)) {
      throw new AiProviderError(
        'output-limit',
        response.providerId,
        emptyTruncatedResponseMessage(response.providerId),
      );
    }
    return response;
  }

  public resolvePromptVariant(taskName: AiTaskName, options: GenerateTextOptions): PromptVariantId {
    const resolved: TaskAiConfigResolved = this.registry.getTaskAiConfig(taskName);
    const override: PromptVariantId | undefined = this.registry.getPromptVariantOverride();
    return selectPromptVariant({
      providerId: options.providerId ?? resolved.providerId,
      taskName,
      model: resolved.model,
      maxTokens: options.maxTokens,
      ...(override === undefined ? {} : { override }),
    });
  }

  private requestGeneration(
    taskName: AiTaskName,
    messages: readonly AiMessage[],
    options: GenerateTextOptions,
  ): Promise<AiGenerateResponse> {
    return options.providerId
      ? this.registry.generateWithProvider(options.providerId, {
          taskName,
          messages,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
          reasoningEffort: options.reasoningEffort,
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        })
      : this.registry.generate({
          taskName,
          messages,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
          reasoningEffort: options.reasoningEffort,
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
  }

  private async observeCall(
    taskName: AiTaskName,
    messages: readonly AiMessage[],
    options: GenerateTextOptions,
    send: () => Promise<AiGenerateResponse>,
  ): Promise<AiGenerateResponse> {
    const startedAt: Date = new Date();

    try {
      const response: AiGenerateResponse = await send();
      this.emitCall(taskName, messages, options, startedAt, { response });
      return response;
    } catch (error) {
      this.emitCall(taskName, messages, options, startedAt, { error });
      throw error;
    }
  }

  private emitCall(
    taskName: AiTaskName,
    messages: readonly AiMessage[],
    options: GenerateTextOptions,
    startedAt: Date,
    outcome: Pick<AiCallObservation, 'response' | 'error'>,
  ): void {
    this.options.onCall?.({
      taskName,
      messages,
      ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
      ...(options.maxTokens === undefined ? {} : { maxTokens: options.maxTokens }),
      ...(options.reasoningEffort === undefined ? {} : { reasoningEffort: options.reasoningEffort }),
      startedAt,
      durationMs: Date.now() - startedAt.getTime(),
      ...outcome,
      ...(options.signal?.aborted === true ? { error: options.signal.reason } : {}),
      ...(options.traceTag === undefined ? {} : { traceTag: options.traceTag }),
    });
  }

  private async sendWithRetry(
    send: () => Promise<AiGenerateResponse>,
    attemptsLeft: number,
    signal: AbortSignal | undefined,
  ): Promise<AiGenerateResponse> {
    try {
      return await send();
    } catch (error) {
      const isDropped: boolean = signal?.aborted === true;
      const canRetry: boolean = attemptsLeft > 1 && isRetryableCall(error) && !isDropped;
      if (!canRetry) {
        throw error;
      }

      return await this.sendWithRetry(send, attemptsLeft - 1, signal);
    }
  }

  private emitUsageIfNeeded(
    taskName: UsageRecord['taskName'],
    response: AiGenerateResponse,
    attribution: UsageAttribution | undefined,
  ): void {
    const onUsage: OnUsageRecordCallback | undefined = this.options.onUsage;

    if (!onUsage) {
      return;
    }

    onUsage({
      taskName,
      providerId: response.providerId,
      model: response.model,
      usage: response.usage,
      ...(response.costUsd === undefined ? {} : { costUsd: response.costUsd }),
      attribution:
        attribution !== undefined && isAttributed(attribution)
          ? attribution
          : projectUsageAttribution,
    });
  }
}
