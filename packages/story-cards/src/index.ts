export {
  type CardPendingApplyReport,
  CardPendingChangesDesk,
  type CardPendingResult,
  type CardSessionSummary,
  type PendingCardChanges,
  type PendingCardSummary,
} from '#cards/useCases/cardPendingChanges';
export {
  type ICardRecommendationAiGateway,
  type RecommendCardsResult,
  RecommendCardsUseCase,
} from '#cards/useCases/recommendCardsUseCase';
export {
  type CardRemovalPlan,
  type RemoveCardResult,
  RemoveCardUseCase,
} from '#cards/useCases/removeCardUseCase';
export { type RenameCardResult, RenameCardUseCase } from '#cards/useCases/renameCardUseCase';
export {
  type CardStatementOrigin,
  type SetCardStatementResult,
  SetCardStatementUseCase,
} from '#cards/useCases/setCardStatementUseCase';
export {
  type BackgroundFactConflictReport,
  CardManager,
  type CardManagerDependencies,
  type CardReading,
  type CardViewReading,
} from '#cards/cardManager';
export {
  buildCardStores,
  buildCardsModule,
  type CardStores,
  type CardStoresDependencies,
  type CardsModuleDependencies,
} from '#cards/cardsModule';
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
export {
  type UnsetCardStatementResult,
  UnsetCardStatementUseCase,
} from '#cards/useCases/unsetCardStatementUseCase';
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
export { CollectCardProposalsUseCase } from '#cards/useCases/collectCardProposalsUseCase';
export {
  type CardIdCollisionPolicy,
  type CreateCardResult,
  CreateCardUseCase,
} from '#cards/useCases/createCardUseCase';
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
export { countPendingProposals } from '#cards/rules/pendingProposals';
