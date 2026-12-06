import {
  GenerateOutlineUseCase,
  NovelPipeline,
  SeedScenesUseCase,
  SynopsisCandidateDesk,
  UpdateProjectContractUseCase,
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

  return {
    generateOutlineUseCase: new GenerateOutlineUseCase(host, ai, repositories),
    novelPipeline: new NovelPipeline(host, ai, repositories, {
      assembleManuscriptUseCase: inputs.manuscript.assembleManuscriptUseCase,
      generateDraftUseCase: inputs.drafts.generateDraftUseCase,
      reviseDraftUseCase: inputs.drafts.reviseDraftUseCase,
      summarizeChaptersUseCase: inputs.manuscript.summarizeChaptersUseCase,
    }),
    seedScenesUseCase: new SeedScenesUseCase(host, repositories),
    synopsisCandidateDesk: new SynopsisCandidateDesk(repositories.noteAbsorb),
    updateProjectContractUseCase: new UpdateProjectContractUseCase(host),
  };
}
