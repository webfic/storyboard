import type { AiGateway, InlineCompletionContext } from '@storyboard/story-ai';
import type { StoryUri } from '@storyboard/story-format';

export interface InlineCompletionRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly prefix: string;
  readonly context: InlineCompletionContext;
}

export interface InlineCompleterDependencies {
  readonly aiGateway: AiGateway;
}

export class InlineCompleter {
  public constructor(private readonly dependencies: InlineCompleterDependencies) {}

  public complete(request: InlineCompletionRequest): Promise<string> {
    const { aiGateway } = this.dependencies;

    return aiGateway
      .createService(request.workspaceRoot)
      .completeInline(request.prefix, request.context, {
        providerId: aiGateway.getTaskProvider('inlineCompletion'),
        attribution: { primary: { kind: 'scene', id: request.sceneStem } },
      });
  }
}
