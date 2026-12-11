import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { StudioProposalApplyResult, WorkspaceCards } from '@storyboard/story-cards';
import type { CreateCardUseCase } from '#app/cards/createCardUseCase';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { CreateSceneUseCase } from '#app/scenes/createSceneUseCase';
import {
  type IStudioFollowUpRepository,
  type IStudioSessionRepository,
  StudioSessionRepository,
} from '@storyboard/story-studio';
import { type StudioChatRequest, StudioChatUseCase } from '#app/studio/studioChatUseCase';
import type { StudioContextRepository } from '#app/studio/studioContextRepository';
import {
  type StudioCreateRequest,
  type StudioCreateResult,
  StudioCreateUseCase,
} from '#app/studio/studioCreateUseCase';
import {
  type StudioEditRequest,
  type StudioEditResult,
  StudioEditUseCase,
} from '#app/studio/studioEditUseCase';
import type {
  StudioProposalApplier,
  StudioProposalPreparation,
} from '#app/studio/studioProposalApplier';
import { StudioCardAuditor, type StudioCardAuditRequest } from '#app/studio/studioCardAuditor';
import type { ConfigBridge } from '@storyboard/story-settings';
import type {
  StudioChatTurn,
  StudioEntity,
  StudioValidationVerdict,
} from '@storyboard/story-contracts';
import type {
  StoryUri,
} from '@storyboard/story-format';
import type { WorkspaceFormatCheck } from '@storyboard/story-planning';
import type { ProjectManager } from '#app/planning/projectManager';

export interface StudioManagerDependencies {
  readonly context: StudioContextRepository;
  readonly followUps: IStudioFollowUpRepository;
  readonly proposalApplier: StudioProposalApplier;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly aiGateway: AiGateway;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly createCard: CreateCardUseCase;
  readonly createScene: CreateSceneUseCase;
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
  private readonly chatUseCase: StudioChatUseCase;
  private readonly editUseCase: StudioEditUseCase;
  private readonly createUseCase: StudioCreateUseCase;
  private readonly cardAuditor: StudioCardAuditor;

  public constructor(private readonly deps: StudioManagerDependencies) {
    const { logger, caches, aiGateway, cards, scenes } = deps;
    const sessions: StudioSessionRepository = new StudioSessionRepository({
      caches,
      cards,
      scenes,
    });

    this.context = deps.context;
    this.followUps = deps.followUps;
    this.sessions = sessions;
    this.chatUseCase = new StudioChatUseCase({ logger, aiGateway });
    this.editUseCase = new StudioEditUseCase({
      chat: this.chatUseCase,
      context: deps.context,
      sessions,
      applier: deps.proposalApplier,
    });
    this.createUseCase = new StudioCreateUseCase({
      createCard: deps.createCard,
      createScene: deps.createScene,
      edit: this.editUseCase,
      cards,
      aiGateway,
      logger,
    });
    this.cardAuditor = new StudioCardAuditor({ aiGateway });
  }

  public chat(request: StudioChatTurnRequest): Promise<readonly StudioChatTurn[]> {
    return this.chatUseCase.execute({
      ...request,
      isValidationEnabled: this.deps.configBridge.isStudioValidationEnabled(),
    });
  }

  public edit(request: StudioEditVerbRequest): Promise<StudioEditResult> {
    return this.editUseCase.execute({
      ...request,
      isValidationEnabled: this.deps.configBridge.isStudioValidationEnabled(),
    });
  }

  public async create(request: StudioCreateVerbRequest): Promise<StudioCreateResult> {
    const format: WorkspaceFormatCheck = await this.deps.project.checkFormat(request.workspaceRoot);
    if (!format.ok) {
      return { ok: false, kind: 'failed', message: format.error.message };
    }

    return await this.createUseCase.execute({
      ...request,
      isValidationEnabled: this.deps.configBridge.isStudioValidationEnabled(),
    });
  }

  public prepareProposal(
    workspaceRoot: StoryUri,
    entity: StudioEntity,
    turn: StudioChatTurn,
  ): Promise<StudioProposalPreparation> {
    return this.deps.proposalApplier.prepare(workspaceRoot, entity, turn);
  }

  public applyProposal(
    workspaceRoot: StoryUri,
    entity: StudioEntity,
    turn: StudioChatTurn,
  ): Promise<StudioProposalApplyResult> {
    return this.deps.proposalApplier.apply(workspaceRoot, entity, turn);
  }

  public auditCard(request: StudioCardAuditRequest): Promise<StudioValidationVerdict> {
    return this.cardAuditor.audit(request);
  }
}
