import {
  AssembleManuscriptUseCase,
  ExportManuscriptUseCase,
  ReviewManuscriptUseCase,
} from '@storyboard/story-manuscript';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface ManuscriptServices {
  readonly assembleManuscriptUseCase: AssembleManuscriptUseCase;
  readonly exportManuscriptUseCase: ExportManuscriptUseCase;
  readonly reviewManuscriptUseCase: ReviewManuscriptUseCase;
}

export function buildManuscriptServices(foundation: EngineFoundation): ManuscriptServices {
  const { logger, aiGateway, repositories } = foundation;

  return {
    assembleManuscriptUseCase: new AssembleManuscriptUseCase({
      logger,
      manuscriptAssembly: repositories.manuscriptAssembly,
    }),
    exportManuscriptUseCase: new ExportManuscriptUseCase({
      manuscriptExport: repositories.manuscriptExport,
    }),
    reviewManuscriptUseCase: new ReviewManuscriptUseCase({
      logger,
      aiGateway,
      manuscriptReview: repositories.manuscriptReview,
    }),
  };
}
