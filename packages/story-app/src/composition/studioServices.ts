import {
  CardPendingChangesDesk,
  CreateCardUseCase,
  CreateSceneUseCase,
  StudioChatUseCase,
  StudioContextRepository,
  StudioCreateUseCase,
  StudioEditUseCase,
  StudioFollowUpRepository,
  StudioProposalApplier,
  StudioSessionRepository,
  type AiGateway,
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
  const { host, ai, repositories } = foundation;
  const aiGateway: AiGateway = ai.gateway;
  const studioChatUseCase: StudioChatUseCase = new StudioChatUseCase({
    logger: host.logger,
    aiGateway,
  });
  const studioContextRepository: StudioContextRepository = new StudioContextRepository(
    host.fileSystem,
    inputs.drafts.revisionPlanRecorder,
    host.cards,
    host.scenes,
    host.summaries,
    inputs.drafts.draftHistoryArchiver,
  );
  const studioSessionRepository: StudioSessionRepository = new StudioSessionRepository({
    caches: host.caches,
    cards: host.cards,
    scenes: host.scenes,
  });
  const studioFollowUpRepository: StudioFollowUpRepository = new StudioFollowUpRepository(
    host.fileSystem,
  );
  const studioProposalApplier: StudioProposalApplier = new StudioProposalApplier({
    fileSystem: host.fileSystem,
    logger: host.logger,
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
      cards: host.cards,
      caches: host.caches,
      applier: studioProposalApplier,
    }),
    studioCreateUseCase: new StudioCreateUseCase({
      createCard: new CreateCardUseCase({ cardWriter: repositories.cardWriter }),
      createScene: new CreateSceneUseCase({
        logger: host.logger,
        fileSystem: host.fileSystem,
        caches: host.caches,
        scenes: host.scenes,
      }),
      edit: studioEditUseCase,
      cards: host.cards,
      aiGateway,
      logger: host.logger,
    }),
  };
}
