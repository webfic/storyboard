import { NovelPipeline } from '@storyboard/story-engine';
import { SynopsisCandidateDesk } from '@storyboard/story-notes';
import type { DraftManager, DraftStores } from '@storyboard/story-drafts';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import type { ManuscriptServices } from '#app/composition/manuscriptServices';
import type { MemoryManager } from '@storyboard/story-memory';

export interface NovelServices {
  readonly novelPipeline: NovelPipeline;
  readonly synopsisCandidateDesk: SynopsisCandidateDesk;
}

export interface NovelServiceInputs {
  readonly manuscript: ManuscriptServices;
  readonly drafts: DraftManager;
  readonly draftStores: DraftStores;
  readonly memory: MemoryManager;
}

export function buildNovelServices(
  foundation: EngineFoundation,
  inputs: NovelServiceInputs,
): NovelServices {
  const { logger, configBridge, aiGateway, providerRegistry, repositories } = foundation;

  return {
    novelPipeline: new NovelPipeline({
      logger,
      configBridge,
      aiGateway,
      providerRegistry,
      novelRunState: repositories.novelRunState,
      novelOutline: repositories.novelOutline,
      sceneSeeds: repositories.sceneSeeds,
      novelReviews: repositories.novelReviews,
      cardWriter: repositories.cardWriter,
      revisionPlanRecorder: inputs.draftStores.revisionPlanRecorder,
      collaborators: {
        assembleManuscriptUseCase: inputs.manuscript.assembleManuscriptUseCase,
        generateDraftUseCase: inputs.drafts.draftGenerator,
        reviseDraftUseCase: inputs.drafts.draftReviser,
        summarizeChaptersUseCase: inputs.memory.summarizer,
      },
    }),
    synopsisCandidateDesk: new SynopsisCandidateDesk(repositories.noteAbsorb),
  };
}
