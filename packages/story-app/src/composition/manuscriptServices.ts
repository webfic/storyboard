import {
  AssembleManuscriptUseCase,
  ChapterSummaryRefresher,
  ExportManuscriptUseCase,
  ReviewManuscriptUseCase,
  SummarizeChaptersUseCase,
  type AiGateway,
} from '@storyboard/story-engine';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface ManuscriptServices {
  readonly assembleManuscriptUseCase: AssembleManuscriptUseCase;
  readonly summarizeChaptersUseCase: SummarizeChaptersUseCase;
  readonly chapterSummaryRefresher: ChapterSummaryRefresher;
  readonly exportManuscriptUseCase: ExportManuscriptUseCase;
  readonly reviewManuscriptUseCase: ReviewManuscriptUseCase;
}

export function buildManuscriptServices(foundation: EngineFoundation): ManuscriptServices {
  const { host, ai, repositories } = foundation;
  const { logger } = host;
  const aiGateway: AiGateway = ai.gateway;
  const summarizeChaptersUseCase: SummarizeChaptersUseCase = new SummarizeChaptersUseCase({
    logger,
    aiGateway,
    chapterSummaries: repositories.chapterSummaries,
  });

  return {
    assembleManuscriptUseCase: new AssembleManuscriptUseCase({
      logger,
      manuscriptAssembly: repositories.manuscriptAssembly,
    }),
    summarizeChaptersUseCase,
    chapterSummaryRefresher: new ChapterSummaryRefresher({
      chapterSummaries: repositories.chapterSummaries,
      summarizer: summarizeChaptersUseCase,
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
