import { CardPendingChangesDesk, CreateCardUseCase } from '@storyboard/story-cards';
import {
  CreateSceneUseCase,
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

export interface StudioServices {
  readonly studioChatUseCase: StudioChatUseCase;
  readonly studioContextRepository: StudioContextRepository;
  readonly studioSessionRepository: StudioSessionRepository;
  readonly studioFollowUpRepository: StudioFollowUpRepository;
  readonly studioProposalApplier: StudioProposalApplier;
  readonly studioEditUseCase: StudioEditUseCase;
  readonly studioCreateUseCase: StudioCreateUseCase;
  readonly cardPendingChanges: CardPendingChangesDesk;
}

export interface StudioServiceInputs {
  readonly drafts: DraftServices;
}

export function buildStudioServices(
  foundation: EngineFoundation,
  inputs: StudioServiceInputs,
): StudioServices {
  const { logger, fileSystem, caches, cards, scenes, summaries, aiGateway, repositories } =
    foundation;
  const studioChatUseCase: StudioChatUseCase = new StudioChatUseCase({
    logger,
    aiGateway,
  });
  const studioContextRepository: StudioContextRepository = new StudioContextRepository(
    fileSystem,
    inputs.drafts.revisionPlanRecorder,
    cards,
    scenes,
    summaries,
    inputs.drafts.draftHistoryArchiver,
  );
  const studioSessionRepository: StudioSessionRepository = new StudioSessionRepository({
    caches,
    cards,
    scenes,
  });
  const studioFollowUpRepository: StudioFollowUpRepository = new StudioFollowUpRepository(
    fileSystem,
  );
  const studioProposalApplier: StudioProposalApplier = new StudioProposalApplier({
    fileSystem,
    logger,
    context: studioContextRepository,
    followUps: studioFollowUpRepository,
    revisions: inputs.drafts.draftHistoryArchiver,
  });
  const studioEditUseCase: StudioEditUseCase = new StudioEditUseCase({
    chat: studioChatUseCase,
    context: studioContextRepository,
    sessions: studioSessionRepository,
    applier: studioProposalApplier,
  });

  return {
    studioChatUseCase,
    studioContextRepository,
    studioSessionRepository,
    studioFollowUpRepository,
    studioProposalApplier,
    studioEditUseCase,
    cardPendingChanges: new CardPendingChangesDesk({
      cards,
      workspaceStores: repositories.workspaceStores,
      applier: studioProposalApplier,
    }),
    studioCreateUseCase: new StudioCreateUseCase({
      createCard: new CreateCardUseCase({ cardWriter: repositories.cardWriter }),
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
