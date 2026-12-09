import type { CardManager } from '@storyboard/story-cards';
import { CreateSceneUseCase } from '@storyboard/story-scenes';
import {
  StudioChatUseCase,
  StudioContextRepository,
  StudioCreateUseCase,
  StudioEditUseCase,
  StudioFollowUpRepository,
  StudioProposalApplier,
  StudioSessionRepository,
} from '@storyboard/story-engine';
import type { DraftServices } from '#app/composition/draftServices';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface StudioProposalServices {
  readonly studioContextRepository: StudioContextRepository;
  readonly studioFollowUpRepository: StudioFollowUpRepository;
  readonly studioProposalApplier: StudioProposalApplier;
}

export interface StudioServices extends StudioProposalServices {
  readonly studioChatUseCase: StudioChatUseCase;
  readonly studioSessionRepository: StudioSessionRepository;
  readonly studioEditUseCase: StudioEditUseCase;
  readonly studioCreateUseCase: StudioCreateUseCase;
}

export interface StudioProposalInputs {
  readonly drafts: DraftServices;
}

export interface StudioServiceInputs {
  readonly proposals: StudioProposalServices;
  readonly cardDesk: CardManager;
}

export function buildStudioProposalServices(
  foundation: EngineFoundation,
  inputs: StudioProposalInputs,
): StudioProposalServices {
  const { logger, fileSystem, cards, scenes, summaries } = foundation;
  const studioContextRepository: StudioContextRepository = new StudioContextRepository(
    fileSystem,
    inputs.drafts.revisionPlanRecorder,
    cards,
    scenes,
    summaries,
    inputs.drafts.draftHistoryArchiver,
  );
  const studioFollowUpRepository: StudioFollowUpRepository = new StudioFollowUpRepository(
    fileSystem,
  );

  return {
    studioContextRepository,
    studioFollowUpRepository,
    studioProposalApplier: new StudioProposalApplier({
      fileSystem,
      logger,
      context: studioContextRepository,
      followUps: studioFollowUpRepository,
      revisions: inputs.drafts.draftHistoryArchiver,
    }),
  };
}

export function buildStudioServices(
  foundation: EngineFoundation,
  inputs: StudioServiceInputs,
): StudioServices {
  const { logger, caches, cards, scenes, aiGateway, repositories } = foundation;
  const { studioContextRepository, studioProposalApplier } = inputs.proposals;
  const studioChatUseCase: StudioChatUseCase = new StudioChatUseCase({
    logger,
    aiGateway,
  });
  const studioSessionRepository: StudioSessionRepository = new StudioSessionRepository({
    caches,
    cards,
    scenes,
  });
  const studioEditUseCase: StudioEditUseCase = new StudioEditUseCase({
    chat: studioChatUseCase,
    context: studioContextRepository,
    sessions: studioSessionRepository,
    applier: studioProposalApplier,
  });

  return {
    ...inputs.proposals,
    studioChatUseCase,
    studioSessionRepository,
    studioEditUseCase,
    studioCreateUseCase: new StudioCreateUseCase({
      createCard: inputs.cardDesk.creator,
      createScene: new CreateSceneUseCase({
        logger,
        scenes,
        sceneRenumberer: repositories.sceneRenumberer,
      }),
      edit: studioEditUseCase,
      cards,
      aiGateway,
      logger,
    }),
  };
}
