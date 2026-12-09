import type { IStudioFollowUpRepository } from '#studio/stores/studioFollowUpRepository';
import type { IStudioSessionRepository } from '#studio/stores/studioSessionRepository';
import type { StudioChatRequest, StudioChatUseCase } from '#studio/useCases/studioChatUseCase';
import type { StudioContextRepository } from '#studio/stores/studioContextRepository';
import type {
  StudioCreateRequest,
  StudioCreateResult,
  StudioCreateUseCase,
} from '#studio/useCases/studioCreateUseCase';
import type {
  StudioEditRequest,
  StudioEditResult,
  StudioEditUseCase,
} from '#studio/useCases/studioEditUseCase';
import type {
  StudioProposalApplier,
  StudioProposalPreparation,
} from '#studio/useCases/studioProposalApplier';
import type { StudioCardAuditor, StudioCardAuditRequest } from '#studio/useCases/studioCardAuditor';
import type { StudioProposalApplyResult } from '@storyboard/story-cards';
import type { ConfigBridge } from '@storyboard/story-settings';
import type {
  StoryUri,
  StudioChatTurn,
  StudioEntity,
  StudioValidationVerdict,
} from '@storyboard/story-model';
import type { ProjectManager, WorkspaceFormatCheck } from '@storyboard/story-planning';

export interface StudioManagerDependencies {
  readonly studioChatUseCase: StudioChatUseCase;
  readonly studioContextRepository: StudioContextRepository;
  readonly studioSessionRepository: IStudioSessionRepository;
  readonly studioFollowUpRepository: IStudioFollowUpRepository;
  readonly studioProposalApplier: StudioProposalApplier;
  readonly studioEditUseCase: StudioEditUseCase;
  readonly studioCreateUseCase: StudioCreateUseCase;
  readonly studioCardAuditor: StudioCardAuditor;
  readonly configBridge: ConfigBridge;
  readonly project: Pick<ProjectManager, 'checkFormat'>;
}

export type StudioEditVerbRequest = Omit<StudioEditRequest, 'isValidationEnabled'>;

export type StudioCreateVerbRequest = Omit<StudioCreateRequest, 'isValidationEnabled'>;

export type StudioChatTurnRequest = Omit<StudioChatRequest, 'isValidationEnabled'>;

export class StudioManager {
  public readonly context: StudioContextRepository;
  public readonly sessions: IStudioSessionRepository;
  public readonly followUps: IStudioFollowUpRepository;

  public constructor(private readonly deps: StudioManagerDependencies) {
    this.context = deps.studioContextRepository;
    this.sessions = deps.studioSessionRepository;
    this.followUps = deps.studioFollowUpRepository;
  }

  public chat(request: StudioChatTurnRequest): Promise<readonly StudioChatTurn[]> {
    return this.deps.studioChatUseCase.execute({
      ...request,
      isValidationEnabled: this.deps.configBridge.isStudioValidationEnabled(),
    });
  }

  public edit(request: StudioEditVerbRequest): Promise<StudioEditResult> {
    return this.deps.studioEditUseCase.execute({
      ...request,
      isValidationEnabled: this.deps.configBridge.isStudioValidationEnabled(),
    });
  }

  public async create(request: StudioCreateVerbRequest): Promise<StudioCreateResult> {
    const format: WorkspaceFormatCheck = await this.deps.project.checkFormat(request.workspaceRoot);
    if (!format.ok) {
      return { ok: false, kind: 'failed', message: format.error.message };
    }

    return await this.deps.studioCreateUseCase.execute({
      ...request,
      isValidationEnabled: this.deps.configBridge.isStudioValidationEnabled(),
    });
  }

  public prepareProposal(
    workspaceRoot: StoryUri,
    entity: StudioEntity,
    turn: StudioChatTurn,
  ): Promise<StudioProposalPreparation> {
    return this.deps.studioProposalApplier.prepare(workspaceRoot, entity, turn);
  }

  public applyProposal(
    workspaceRoot: StoryUri,
    entity: StudioEntity,
    turn: StudioChatTurn,
  ): Promise<StudioProposalApplyResult> {
    return this.deps.studioProposalApplier.apply(workspaceRoot, entity, turn);
  }

  public auditCard(request: StudioCardAuditRequest): Promise<StudioValidationVerdict> {
    return this.deps.studioCardAuditor.audit(request);
  }
}
