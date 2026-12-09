import { NovelPipeline, SynopsisCandidateDesk } from '@storyboard/story-engine';
import type { DraftServices } from '#app/composition/draftServices';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import type { ManuscriptServices } from '#app/composition/manuscriptServices';
import type { MemoryManager } from '@storyboard/story-memory';

export interface NovelServices {
  readonly novelPipeline: NovelPipeline;
  readonly synopsisCandidateDesk: SynopsisCandidateDesk;
}

export interface NovelServiceInputs {
  readonly manuscript: ManuscriptServices;
  readonly drafts: DraftServices;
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
      revisionPlanRecorder: inputs.drafts.revisionPlanRecorder,
      collaborators: {
        assembleManuscriptUseCase: inputs.manuscript.assembleManuscriptUseCase,
        generateDraftUseCase: inputs.drafts.generateDraftUseCase,
        reviseDraftUseCase: inputs.drafts.reviseDraftUseCase,
        summarizeChaptersUseCase: inputs.memory.summarizer,
      },
    }),
    synopsisCandidateDesk: new SynopsisCandidateDesk(repositories.noteAbsorb),
  };
}
