import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { ICardCollectRepository } from '#engine/application/cards/cardRepositories';
import type { IUseCase } from '#engine/application/useCase';
import { buildCardCollectProposals } from '#engine/ai/cardCollectBuilder';
import type { StoryboardCard, StoryUri, CardCollectProposal } from '@storyboard/story-model';

export interface CollectCardProposalsRequest {
  readonly workspaceRoot: StoryUri;
  readonly card: StoryboardCard;
}

export interface CollectCardProposalsUseCaseDependencies {
  readonly aiGateway: AiGateway;
  readonly cardCollect: ICardCollectRepository;
}

export class CollectCardProposalsUseCase implements IUseCase<
  CollectCardProposalsRequest,
  CardCollectProposal[]
> {
  public constructor(private readonly dependencies: CollectCardProposalsUseCaseDependencies) {}

  public async execute(request: CollectCardProposalsRequest): Promise<CardCollectProposal[]> {
    const { workspaceRoot, card } = request;
    const { aiGateway, cardCollect } = this.dependencies;
    const [drafts, characterRoster] = await Promise.all([
      cardCollect.loadDrafts(workspaceRoot),
      cardCollect.loadCharacterRoster(workspaceRoot),
    ]);

    return await buildCardCollectProposals({
      aiService: aiGateway.createService(workspaceRoot),
      card,
      characterRoster,
      drafts,
    });
  }
}
