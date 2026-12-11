export { NodeUri } from '#model/paths/nodeUri';
export { computePersonaCardHash, computeBackgroundCardHash } from '#model/domain/files/cardMemory';
export {
  computeInterviewContractHash,
  computeInterviewSceneHash,
  parseInterviewAxesFile,
  parseInterviewWorkingModel,
} from '#model/domain/files/interview';
export type {
  SceneDialogueTurn,
  SceneDialogueRecord,
  VoiceSeeds,
} from '#model/domain/files/sceneDialogue';
export {
  serializeSceneDialogue,
  parseSceneDialogue,
  computeDraftBodyHash,
} from '#model/domain/files/sceneDialogue';
export type { ElementSlugLookup, ElementBundleContent } from '#model/domain/cardProjection';
export {
  projectCharacterCard,
  projectBackgroundCard,
  projectNarratorCard,
  planCharacterBundle,
  planBackgroundBundle,
  planNarratorBundle,
} from '#model/domain/cardProjection';
export { withCharactersAtPlace } from '#model/domain/placeCharacters';
export { applyCardCollectProposals, shouldProposeCardCollect } from '#model/domain/cardCollect';
export type { ChapterSummary, ChapterSummaryAudit } from '#model/domain/chapterSummaries';
export {
  buildChapterSummariesMarkdown,
  mergeChapterSummary,
  auditChapterSummaries,
  formatChapterSummaryStaleWarning,
} from '#model/domain/chapterSummaries';
export {
  parseDraftHistoryRevision,
  nextDraftHistoryRevision,
  archiveExistingDraft,
} from '#model/domain/files/draftHistory';
export type { DraftHistoryFileSystem } from '#model/domain/files/draftHistory';
export type { NovelRunState } from '#model/domain/files/novelRunState';
export { parseNovelRunState, serializeNovelRunState } from '#model/domain/files/novelRunState';
export type { RevisionPlanEntry, RevisionPlan } from '#model/domain/files/revisionPlan';
export {
  createEmptyRevisionPlan,
  upsertRevisionEntry,
  serializeRevisionPlan,
  parseRevisionPlan,
} from '#model/domain/files/revisionPlan';
export type { SceneCacheRecord } from '#model/domain/files/sceneCache';
export {
  sceneNarrationHashInput,
  readSceneCacheFile,
  writeSceneCacheFile,
  computeSceneInputHash,
} from '#model/domain/files/sceneCache';
export {
  parseStudioFollowUps,
  serializeStudioFollowUps,
  selectFollowUpsFor,
  resolveFollowUpsFor,
  addFollowUps,
  removeFollowUp,
} from '#model/domain/files/studioFollowUp';
export type { StudioFollowUp } from '#model/domain/files/studioFollowUp';
export {
  studioSessionVersion,
  parseStudioSession,
  serializeStudioSession,
  deriveStudioSessionTitle,
} from '#model/domain/files/studioSession';
export type { StudioSession } from '#model/domain/files/studioSession';
export type { UsageLedgerEntry } from '#model/domain/files/usageLedger';
export {
  emptyUsageSummary,
  usageAmountOfEntry,
  computeUsageSummaryFromEntries,
  serializeUsageLedgerEntry,
  parseUsageLedgerEntry,
} from '#model/domain/files/usageLedger';
export type {
  WorkspaceRunLockOwner,
  WorkspaceRunLockHolder,
  WorkspaceRunLockRecord,
} from '#model/domain/files/workspaceRunLock';
export {
  workspaceRunLockOwners,
  workspaceRunLockTiming,
  createWorkspaceRunLockRecord,
  isWorkspaceRunLockStale,
  describeWorkspaceRunLockHolder,
} from '#model/domain/files/workspaceRunLock';
export { validateGenerationContract } from '#model/domain/generationContract';
export type { ManuscriptExportFormat } from '#model/domain/manuscriptExport';
export { renderManuscriptExport } from '#model/domain/manuscriptExport';
export { buildManuscriptReviewMarkdown } from '#model/domain/manuscriptReview';
export type {
  NoteCardFact,
  NoteCardPlan,
  NoteVoiceSeed,
  NoteAbsorbPlan,
} from '#model/domain/notes/noteAbsorbPlan';
export { listKnownNoteEntities, buildNoteAbsorbPlan } from '#model/domain/notes/noteAbsorbPlan';
export type { NotionRecord, NotionBlockNode } from '#model/domain/notes/notionBlocks';
export {
  asNotionRecord,
  normalizeNotionId,
  parseNotionPageId,
  canonicalNotionPageUrl,
  isNotionUrl,
  notionRichText,
  renderNotionBlocks,
  listNotionChildren,
  listNotionLinkedPageIds,
  notionPageTitle,
  renderNotionProperties,
} from '#model/domain/notes/notionBlocks';
export { isResumable } from '#model/domain/novelRunPlan';
export type { SceneBundleOnDisk, SceneRenameStep } from '#model/domain/sceneNumbering';
export {
  planSceneRenames,
  listMisnumberedScenes,
  isSceneRenameHoldingPath,
} from '#model/domain/sceneNumbering';
export type { CardLineRemoval, SceneCardRemoval } from '#model/domain/cardRemoval';
export { removeCardFromLines, removeCardFromScene } from '#model/domain/cardRemoval';
export {
  readPendingStatements,
  readPendingHeader,
  replacePendingHeader,
  replacePendingStatements,
  readPendingExclusions,
  replacePendingExclusions,
} from '#model/domain/sessionPending';
export type { PendingHeaderChange } from '#model/domain/sessionPending';
export type { GeneratedSceneSeed } from '#model/domain/sceneSeedFactory';
export { buildSceneSeeds } from '#model/domain/sceneSeedFactory';
export { deriveSceneGrounding } from '#model/domain/sceneGroundingDerivation';
export {
  projectThreadsOfStructure,
  structureWithProjectThreads,
} from '#model/domain/structureThreads';
export type { StudioPatchTarget, StudioPatchResult } from '#model/domain/studio/studioPatch';
export { applyStudioPatch } from '#model/domain/studio/studioPatch';
export type { AddressSubstitution, CoinedAddress } from '#model/domain/addressTerms';
export {
  extractQuotedAddressTerms,
  findBeatCoinedAddresses,
  findBeatCoinedAddressTerms,
  listAddressTermsCoinedAfter,
  withholdCatchphrases,
  findEarlyAddressTermsInLines,
  planSectionWithheldAddressTerms,
  planRevisionWithheldAddressTerms,
  formatWithheldAddressFact,
  formatWithheldAddressInstruction,
  findWithheldAddressTermsUsed,
  findKinshipAddressSubstitutions,
} from '#model/domain/addressTerms';
export type { CatchphraseCount, CatchphraseBudget } from '#model/domain/catchphrases';
export {
  countCatchphrase,
  countCatchphrases,
  sumCatchphraseCounts,
  planSectionCatchphraseBudgets,
  describeCatchphraseBudget,
} from '#model/domain/catchphrases';
export type { VoiceSampleBounds, VoiceSampleSettings } from '#model/domain/dialogueCorpus';
export { selectRepresentativeDialogue } from '#model/domain/dialogueCorpus';
export { countPendingProposals } from '#model/domain/pendingProposals';
export {
  hasStoryboardProjectAt,
  anyStoryboardProjectInWorkspaceFolders,
} from '#model/paths/projectDetection';
export type { StoryboardProjectPaths } from '#model/paths/projectPaths';
export {
  getStoryboardProjectPaths,
  resolveThreadPaths,
  isDraftMarkdownFile,
  isDirectSceneCardFile,
  resolveSceneBundleStem,
  isSafeStudioEntityKey,
  isDirectCharacterCardFile,
  isDirectBackgroundCardFile,
  characterCardPath,
  characterProfilePath,
  backgroundCardPath,
  narratorCardPath,
  sceneCardPath,
  scenePath,
  draftPath,
  joinUri,
  parseCardIdFromPath,
} from '#model/paths/projectPaths';
export { sceneContextPaths } from '#model/paths/sceneContextPaths';
export type { SceneCacheKey } from '#model/paths/sceneCacheWorkspace';
export {
  sceneCacheDirectoryPath,
  sceneCacheFilePath,
  sceneReviseRoundsPath,
} from '#model/paths/sceneCacheWorkspace';
export type { SlopFinding } from '#model/domain/slop';
export { analyzeSlop } from '#model/domain/slop';
export type { CompositionPreset } from '#model/domain/compositionPresets';
export { buildCompositionPreset } from '#model/domain/compositionPresets';
export type { TextSpan } from '#model/domain/beatLocations';
export { addBeatSpansToWarnings } from '#model/domain/beatLocations';
export type { DraftWarning, SceneWarning } from '#model/domain/draftWarnings';
export { draftWarningMessages } from '#model/domain/draftWarnings';
export type { IBackgroundFactConflictStore } from '#model/ports/backgroundFactConflicts';
export type { ICardFactReader } from '#model/ports/cardFactReader';
export type {
  CardRemovalLine,
  PlannedWrite,
  CardReferenceRemoval,
  ICardReferenceHolder,
} from '#model/ports/cardReferenceHolder';
export type {
  CardBundleKind,
  CardRoster,
  PlannedCardChanges,
  ICardRepository,
  ICardWriterRepository,
  ICardRecommendationRepository,
  CardRecommendationInput,
  RecommendationSource,
} from '#model/ports/cardRepositories';
export type { ICardSidebarRepository } from '#model/ports/cardSidebarRepository';
export type { IChapterDraftSource } from '#model/ports/chapterDraftSource';
export type {
  SceneMemory,
  ISceneMemoryStores,
  ISceneCacheRepository,
  ManuscriptAssemblySource,
  IChapterSummaryRepository,
  IChapterSummaryLedger,
} from '#model/ports/memoryRepositories';
export type {
  IPersonaMemoryStore,
  IBackgroundMemoryStore,
  ISceneDialogueCorpus,
  ISceneDialogueStore,
} from '#model/ports/memoryStores';
export type {
  CreateNarratorCardResult,
  RemoveNarratorCardResult,
  INarratorCardRepository,
} from '#model/ports/narratorCardRepository';
export type {
  NoteSynopsisCandidate,
  INoteAbsorbRepository,
} from '#model/ports/noteAbsorbRepository';
export type {
  IProjectRepository,
  INovelOutlineRepository,
  ISceneSeedRepository,
  IOutlineRepository,
} from '#model/ports/planningRepositories';
export type { ISceneBreakFormat } from '#model/ports/sceneBreakFormat';
export type {
  ChapterNarrationDefaults,
  ISceneNarrationResolver,
} from '#model/ports/sceneNarrationResolver';
export type {
  SceneRosterEntry,
  SceneRoster,
  WriteSceneCardOptions,
  WrittenScene,
  ISceneRepository,
  IChapterOutlineStore,
  SceneBundleContent,
} from '#model/ports/sceneRepositories';
export type { ISceneRenameFollower } from '#model/ports/sceneRenameFollower';
export type { ISceneSidebarRepository } from '#model/ports/sceneSidebarRepository';
export type {
  StoryFileSnapshot,
  StoryFeatureSource,
  IStoryFeatureRepository,
} from '#model/ports/storyFeatureSource';

export { unknownDialogueSpeaker } from '#model/domain/files/sceneDialogue';
export {
  type IUseCase,
  type UseCaseFailure,
  failedResult,
  runUseCase,
} from '#model/domain/useCase';
export { type SettingsConfigFiles } from '#model/rpc/settings';
export {
  type StoryboardRequestMethod,
  type StoryboardRequestPayload,
  type StoryboardResponsePayload,
} from '#model/rpc/registry';
export {
  type StoryboardRequestMessage,
  createStoryboardErrorResponse,
  createStoryboardSuccessResponse,
  parseStoryboardRequestMessage,
} from '#model/rpc/envelope';
export type {
  RelationGraphInitialData,
  SidebarCardsInitialData,
  SidebarScenesInitialData,
  StudioInitialData,
} from '#model/rpc/initialData';
