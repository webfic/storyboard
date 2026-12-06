import {
  AssembleManuscriptUseCase,
  ChapterSummaryRefresher,
  ExportManuscriptUseCase,
  ReviewManuscriptUseCase,
  SummarizeChaptersUseCase,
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

  return {
    assembleManuscriptUseCase: new AssembleManuscriptUseCase(host, repositories),
    summarizeChaptersUseCase: new SummarizeChaptersUseCase(host, ai, repositories),
    chapterSummaryRefresher: new ChapterSummaryRefresher({ host, ai, repositories }),
    exportManuscriptUseCase: new ExportManuscriptUseCase(repositories),
    reviewManuscriptUseCase: new ReviewManuscriptUseCase(host, ai, repositories),
  };
}
