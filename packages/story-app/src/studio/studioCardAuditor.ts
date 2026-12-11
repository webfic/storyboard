import type { AiGateway } from '@storyboard/story-ai';
import type { StudioValidationVerdict } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';

export interface StudioCardAuditRequest {
  readonly workspaceRoot: StoryUri;
  readonly entityLabel: string;
  readonly cardText: string;
  readonly context: string;
}

export interface StudioCardAuditorDependencies {
  readonly aiGateway: AiGateway;
}

export class StudioCardAuditor {
  public constructor(private readonly dependencies: StudioCardAuditorDependencies) {}

  public audit(request: StudioCardAuditRequest): Promise<StudioValidationVerdict> {
    const { aiGateway } = this.dependencies;

    return aiGateway.createService(request.workspaceRoot).auditStudioEntity(
      {
        entityLabel: request.entityLabel,
        cardText: request.cardText,
        context: request.context,
      },
      { providerId: aiGateway.getTaskProvider('studioValidation') },
    );
  }
}
