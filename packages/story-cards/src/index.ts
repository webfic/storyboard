export { buildCardStores, type CardStores, type CardStoresDependencies } from '#cards/cardsModule';
export type {
  CardReferenceRemoval,
  CardRemovalLine,
  ICardReferenceHolder,
  PlannedWrite,
} from '#cards/ports/cardReferenceHolder';
export type {
  IStudioProposalApplier,
  StudioProposalApplyResult,
} from '#cards/ports/studioProposalApplier';
export { ElementMemoryRepository } from '#cards/stores/elementMemoryRepository';
export { WorkspaceCards } from '#cards/stores/workspaceCards';
export { FindingStore } from '#cards/stores/findingStore';
export {
  type CardRecommendationAiService,
  type RecommendedCard,
  buildCardRecommendations,
  normalizeRecommendationKey,
} from '#cards/rules/cardRecommendationBuilder';
export type { ICardCollectRepository } from '#cards/ports/cardRepositories';
export { NarratorCardRepository } from '#cards/stores/narratorCardRepository';
export {
  type CardCollectAiService,
  type CollectDraft,
  buildCardCollectProposals,
  filterDraftsForCard,
} from '#cards/rules/cardCollectBuilder';
export { CardSidebarRepository } from '#cards/stores/cardSidebarRepository';
export { CardCollectRepository } from '#cards/stores/cardCollectRepository';
export { BackgroundFactConflictStore } from '#cards/stores/backgroundFactConflictStore';
export { CardWriterRepository } from '#cards/stores/cardWriterRepository';
