import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { IStoryboardLogger } from '#engine/ports/logger';
import type { BibleSubjectKind, StoryUri } from '@storyboard/story-model';
import type { IUseCase } from '#engine/application/useCase';
import {
  buildCardRecommendations,
  type CardRecommendationAiService,
  type RecommendedCard,
} from '#engine/ai/cardRecommendationBuilder';
import type {
  CardRecommendationInput,
  ICardRecommendationRepository,
} from '#engine/application/cards/cardRepositories';

export interface ICardRecommendationAiGateway {
  createService(workspaceRoot: StoryUri): CardRecommendationAiService;
}

export type RecommendCardsRequest = {
  readonly category: BibleSubjectKind;
  readonly shouldCancel?: () => boolean;
  readonly workspaceRoot: StoryUri;
};

export type RecommendCardsResult =
  | { readonly kind: 'cancelled'; readonly ok: false }
  | { readonly kind: 'failed'; readonly message: string; readonly ok: false }
  | { readonly kind: 'no_sources'; readonly ok: true }
  | {
      readonly kind: 'recommended';
      readonly ok: true;
      readonly recommendations: readonly RecommendedCard[];
    };

export interface RecommendCardsUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly cardRecommendations: ICardRecommendationRepository;
}

export class RecommendCardsUseCase implements IUseCase<
  RecommendCardsRequest,
  RecommendCardsResult
> {
  public constructor(private readonly dependencies: RecommendCardsUseCaseDependencies) {}

  public async execute(request: RecommendCardsRequest): Promise<RecommendCardsResult> {
    if (request.shouldCancel?.()) {
      return { kind: 'cancelled', ok: false };
    }

    try {
      const input: CardRecommendationInput = await this.dependencies.cardRecommendations.load(
        request.workspaceRoot,
        request.category,
      );

      if (input.sources.length === 0) {
        return { kind: 'no_sources', ok: true };
      }

      const recommendations: RecommendedCard[] = await buildCardRecommendations({
        category: request.category,
        sources: input.sources,
        existingNames: input.existingNames,
        aiService: this.dependencies.aiGateway.createService(request.workspaceRoot),
      });

      if (request.shouldCancel?.()) {
        return { kind: 'cancelled', ok: false };
      }

      return { kind: 'recommended', ok: true, recommendations };
    } catch (error) {
      this.dependencies.logger.error('Card recommendation failed', error);

      return {
        kind: 'failed',
        message: error instanceof Error ? error.message : '카드 추천에 실패했습니다.',
        ok: false,
      };
    }
  }
}
