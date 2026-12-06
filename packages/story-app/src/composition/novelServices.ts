import {
  GenerateOutlineUseCase,
  NovelPipeline,
  SeedScenesUseCase,
  SynopsisCandidateDesk,
  UpdateProjectContractUseCase,
  type AiGateway,
} from '@storyboard/story-engine';
import type { DraftServices } from '#app/composition/draftServices';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import type { ManuscriptServices } from '#app/composition/manuscriptServices';

export interface NovelServices {
  readonly generateOutlineUseCase: GenerateOutlineUseCase;
  readonly novelPipeline: NovelPipeline;
  readonly seedScenesUseCase: SeedScenesUseCase;
  readonly synopsisCandidateDesk: SynopsisCandidateDesk;
  readonly updateProjectContractUseCase: UpdateProjectContractUseCase;
}

export interface NovelServiceInputs {
  readonly manuscript: ManuscriptServices;
  readonly drafts: DraftServices;
}

export function buildNovelServices(
  foundation: EngineFoundation,
  inputs: NovelServiceInputs,
): NovelServices {
  const { host, ai, repositories } = foundation;
  const { logger, fileSystem } = host;
  const aiGateway: AiGateway = ai.gateway;

  return {
    generateOutlineUseCase: new GenerateOutlineUseCase({
      logger,
      aiGateway,
      outline: repositories.outline,
      novelOutline: repositories.novelOutline,
      cardWriter: repositories.cardWriter,
    }),
    novelPipeline: new NovelPipeline({
      logger,
      configBridge: host.configBridge,
      aiGateway,
      providerRegistry: ai.providerRegistry,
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
        summarizeChaptersUseCase: inputs.manuscript.summarizeChaptersUseCase,
      },
    }),
    seedScenesUseCase: new SeedScenesUseCase({
      logger,
      fileSystem,
      sceneSeeds: repositories.sceneSeeds,
      novelOutline: repositories.novelOutline,
    }),
    synopsisCandidateDesk: new SynopsisCandidateDesk(repositories.noteAbsorb),
    updateProjectContractUseCase: new UpdateProjectContractUseCase({
      logger,
      fileSystem,
      cards: host.cards,
    }),
  };
}
