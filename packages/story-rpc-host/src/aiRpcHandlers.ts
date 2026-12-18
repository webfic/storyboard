import type { StoryUri } from '@storyboard/story-format';
import { emptyUsageSummary } from '@storyboard/story-model';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import { type StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';
import { type AiManager, type UsageLedgerRecorder } from '@storyboard/story-app';

export interface AiRpcHandlersOptions {
  readonly onStreamChunk?: (requestId: string, delta: string) => Promise<void>;
}

export class AiRpc {
  public constructor(
    private readonly ai: AiManager,
    private readonly options: AiRpcHandlersOptions = {},
  ) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'ai.providers.list': async (): Promise<StoryboardResponsePayload<'ai.providers.list'>> => ({
        providers: await this.ai.listProviders(),
      }),
      'ai.providers.checkConnection': async (
        payload,
      ): Promise<StoryboardResponsePayload<'ai.providers.checkConnection'>> =>
        this.ai.checkConnection(payload.providerId),
      'ai.generate': async (payload): Promise<StoryboardResponsePayload<'ai.generate'>> =>
        this.ai.generateWithProvider(payload.providerId, {
          taskName: payload.taskName,
          messages: payload.messages,
          temperature: payload.temperature,
          maxTokens: payload.maxTokens,
        }),
      'ai.generateStream': async (
        payload,
        request,
      ): Promise<StoryboardResponsePayload<'ai.generateStream'>> => {
        let finalResponse: StoryboardResponsePayload<'ai.generateStream'> | undefined;

        for await (const chunk of this.ai.generateStreamWithProvider(payload.providerId, {
          taskName: payload.taskName,
          messages: payload.messages,
          temperature: payload.temperature,
          maxTokens: payload.maxTokens,
        })) {
          if (chunk.type === 'text-delta') {
            await this.options.onStreamChunk?.(request.id, chunk.delta);
            continue;
          }

          finalResponse = chunk.response;
        }

        if (!finalResponse) {
          throw new Error('AI streaming completed without a final response.');
        }

        return finalResponse;
      },
    };
  }
}

export interface UsageRpcDependencies {
  readonly recorder: UsageLedgerRecorder;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

export class UsageRpc {
  public constructor(private readonly deps: UsageRpcDependencies) {}

  public handlers(): Pick<StoryboardRpcHandlers, 'usage.read'> {
    return {
      'usage.read': async (): Promise<StoryboardResponsePayload<'usage.read'>> => {
        const root: StoryUri | undefined = await this.deps.getProjectRoot();

        if (!root) {
          return emptyUsageSummary();
        }

        return this.deps.recorder.getSummary(root);
      },
    };
  }
}
