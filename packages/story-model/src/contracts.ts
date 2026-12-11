export type { BackgroundFacetId, BackgroundHeader } from '#model/element/background';
export { backgroundElement, backgroundHeaderSchema } from '#model/element/background';
export type {
  CharacterRole,
  CharacterFacetId,
  CharacterAttributeKey,
  CharacterAttributes,
  CharacterHeader,
} from '#model/element/character';
export {
  characterRoles,
  characterRoleLabels,
  isCharacterRole,
  characterElement,
  characterAttributeKeys,
  characterHeaderSchema,
} from '#model/element/character';
export type { CommonFacetId } from '#model/element/commonFacets';
export { commonFacetRows } from '#model/element/commonFacets';
export type { ElementHeader } from '#model/element/elementHeader';
export { elementHeaderSchemas, getElementDisplayName } from '#model/element/elementHeader';
export {
  elementIdPattern,
  elementSlugPattern,
  isElementId,
  isElementSlug,
  elementIdSchema,
  elementSlugSchema,
  headerTextSchema,
  headerTextListSchema,
} from '#model/element/elementId';
export type { ElementKind } from '#model/element/elementKind';
export { elementKinds, elementKindLabels, isElementKind } from '#model/element/elementKind';
export type {
  FacetShape,
  FacetHome,
  FacetQualifierRule,
  CardSectionId,
  FacetConsumer,
  StatementFacetRow,
  ElementDefinition,
} from '#model/element/facet';
export {
  cardSectionIds,
  cardSectionLabels,
  promptFacetConsumers,
  isSingleValuedShape,
} from '#model/element/facet';
export type { StatementFacetId } from '#model/element/facetCatalog';
export {
  elementDefinitions,
  statementFacetCatalog,
  isStatementFacetId,
  getStatementFacetRow,
  listStatementFacetsOf,
  isStatementFacetOf,
  listSectionFacets,
} from '#model/element/facetCatalog';
export type {
  NarratorPerson,
  NarratorKnowledge,
  NarrativeTense,
  NarratorHeader,
} from '#model/element/narrator';
export {
  narratorPersons,
  narratorKnowledges,
  narrativeTenses,
  narratorPersonLabels,
  narratorKnowledgeLabels,
  narrativeTenseLabels,
  narratorElement,
  narratorHeaderSchema,
} from '#model/element/narrator';
export type { SceneFacetId, SceneHeader, Beat } from '#model/element/scene';
export { sceneElement, isSceneSlug, sceneHeaderSchema, beatSchema } from '#model/element/scene';
export type {
  StatementOrigin,
  StatementSource,
  Statement,
  StoryStateStatement,
  StatementKindIssue,
} from '#model/element/statement';
export {
  statementOrigins,
  statementSourceSchema,
  statementSchema,
  statementListSchema,
  storyStateStatementSchema,
  findStatementsOutsideKind,
  isAuthorStatement,
} from '#model/element/statement';
export type { StatementMergeResult } from '#model/element/statementMerge';
export { mergeStatements } from '#model/element/statementMerge';
export { normalizeCardListText, isSameStatementText } from '#model/element/statementText';
export type { StoryStateFacetId, StoryStateFacetRow } from '#model/element/storyStateFacets';
export { storyStateFacetRows, isStoryStateFacetId } from '#model/element/storyStateFacets';
export {
  storyboardProjectVersion,
  legacyProjectVersion,
  ProjectVersionError,
  ProjectFieldError,
  assertNoRetiredProjectFields,
  assertSupportedProjectVersion,
  projectFormats,
  pointOfViews,
  pointOfViewCatalog,
  pointOfViewLabels,
  contractFieldKeys,
  contractFieldLabels,
  projectEditorSchema,
  compositionKinds,
  compositionCatalog,
  compositionKindLabels,
  mainThreadId,
  projectNarrationSchema,
  projectSettingSchema,
  storyboardProjectSchema,
} from '#model/format/project';
export type {
  ProjectVersionErrorCode,
  ProjectFieldErrorCode,
  ProjectFormat,
  PointOfView,
  NarrativeChoiceLabels,
  ContractFieldKey,
  ProjectEditor,
  CompositionKind,
  StoryThread,
  StoryThreadEntry,
  ProjectNarration,
  ProjectSetting,
  StoryboardProject,
} from '#model/format/project';
export type {
  NarratorCard,
  NarrationDirective,
  PointOfViewDerivation,
  NarrationErrorCode,
  NarrationSources,
} from '#model/format/narrator';
export {
  narratorCardSchema,
  deriveNarrationFromPointOfView,
  NarrationError,
  resolveNarration,
  isPointOfView,
} from '#model/format/narrator';
export {
  cardIdPattern,
  cardTypes,
  characterRoleSchema,
  characterRelationSchema,
  cardSchema,
  isCardType,
  isBackgroundCard,
  joinCardText,
  backgroundPlaceFacts,
  splitCardTextToList,
  characterMatchTokens,
  formatCardAttributes,
  formatCharacterProfileLines,
} from '#model/format/card';
export type {
  CardType,
  CharacterRef,
  RelationLink,
  AttributeCandidate,
  CharacterRelation,
  CharacterCard,
  LocationBackgroundCard,
  BackgroundCard,
  StoryboardCard,
} from '#model/format/card';
export {
  sceneFileNamePattern,
  sceneStemPattern,
  sceneGroundingFieldKeys,
  sceneGroundingSchema,
  sceneGroundingFieldLabels,
  sceneBeatDetailSchema,
  sceneBeatSchema,
  sceneBeatText,
  findUnknownBeatCast,
  sceneBeatCoordinateLabels,
  formatSceneBeatCoordinates,
  renderSceneBeat,
  sceneFrontmatterSchema,
  sceneCardSchema,
  toSceneFrontmatter,
  sceneStructureTextFields,
  sceneStructureListFields,
  isSceneStructureListField,
  sceneSeedSectionLabels,
  sceneSummaryLabel,
  renderSceneCardBody,
  extractSceneNarrativeSource,
  splitSceneNarrativeSource,
  parseSceneFileName,
  parseSceneStem,
  resolveSceneOrder,
} from '#model/format/scene';
export type {
  SceneGroundingFieldKey,
  SceneGrounding,
  SceneBeatDetail,
  SceneBeat,
  UnknownBeatCast,
  SceneFrontmatter,
  SceneCard,
  SceneFileNameParts,
  SceneFile,
  SceneStructureTextField,
  SceneStructureListField,
  SceneStructureFieldKey,
  SceneSeedSection,
  SceneNarrativeParts,
} from '#model/format/scene';
export {
  storyBibleVersion,
  bibleSubjectKinds,
  revealFromScene,
  revealKnownBy,
  resolveStoryTime,
  selectInjectedFacts,
} from '#model/format/bible';
export type {
  BibleFactStatus,
  BibleSubjectKind,
  BibleFactSubject,
  BibleFact,
  StoryBible,
  InjectionOptions,
} from '#model/format/bible';
export type { JsonRecord } from '#model/format/unknownValues';
export {
  isJsonRecord,
  coerceOptionalString,
  coerceStringList,
  extractErrorMessage,
} from '#model/format/unknownValues';
export type {
  InterviewCardKind,
  InterviewAxisValue,
  InterviewAxis,
  InterviewSceneAxes,
  InterviewAxisSet,
  InterviewAxesFile,
  InterviewQuestionSource,
  InterviewOption,
  InterviewAnswer,
  InterviewRecord,
  InterviewTallies,
  InterviewCardAnswers,
  InterviewCardValues,
  InterviewWorkingModel,
  InterviewQuestion,
  InterviewOpenAxis,
  InterviewBeatSituation,
  InterviewUnreadableWorkingModel,
  InterviewCardCoverage,
  InterviewClassification,
  InterviewAnswerInput,
  InterviewAnswerOutcome,
  InterviewDistillExclusion,
  InterviewSessionSummary,
  InterviewOpening,
  InterviewConfirmation,
} from '#model/format/interview';
export {
  interviewCardKinds,
  relationSpeechAxisId,
  createCustomValueId,
  interviewAxesFileSchema,
  interviewWorkingModelSchema,
  emptyInterviewAxesFile,
  interviewQuestionSchema,
  interviewCardCoverageSchema,
  interviewOpeningSchema,
  interviewAnswerInputSchema,
  interviewAnswerOutcomeSchema,
  interviewConfirmationSchema,
  interviewDistillExclusionSchema,
  interviewSessionSummarySchema,
} from '#model/format/interview';
export type {
  AiProviderId,
  ModelPricePerMillion,
  ProviderCatalogEntry,
  ProviderModelEntry,
  ProviderModelOption,
  ProviderModelOptions,
  ProviderTransport,
} from '#model/contracts/providerCatalog';
export {
  acceptsSeed,
  acceptsTemperature,
  aiProviderIds,
  connectionCheckFailedMessage,
  generationFailedMessage,
  missingApiKeyMarker,
  missingApiKeyMessage,
  missingModelMessage,
  getDefaultModelId,
  getProviderDisplayName,
  isModelInCatalogForProvider,
  listSelectableProviderIds,
  providerCatalog,
  storyboardModelCatalog,
  storyboardModelPricing,
} from '#model/contracts/providerCatalog';
export type {
  AiTaskName,
  AiTaskCatalogEntry,
  UsageCacheAmount,
  UsageAmount,
  UsageSummaryByEntity,
} from '#model/contracts/ai';
export {
  aiTaskCatalog,
  aiTaskNames,
  aiTaskLabels,
  usageCacheHitRate,
  formatUsd,
  emptyUsageAmount,
  addUsageAmount,
  isAiProviderId,
  requiresApiKey,
} from '#model/contracts/ai';
export type {
  StoryboardSettingKind,
  StoryboardSettingDefinition,
} from '#model/contracts/settingCatalog';
export {
  decimalSettingStep,
  storyboardSettingCatalog,
  storyboardSettingKeys,
  findStoryboardSetting,
  isValidStoryboardSettingValue,
  parseSettingNumberInput,
  isOnDecimalStep,
  booleanSettingDefault,
  integerSettingDefault,
  decimalSettingDefault,
  stringSettingDefault,
  clampIntegerSetting,
  clampDecimalSetting,
} from '#model/contracts/settingCatalog';
export type {
  StudioAgentEntityKind,
  StudioAgentLookupRequest,
  StudioAgentToolName,
  StudioAgentToolSpan,
  StudioAgentInvokeRequest,
  StudioCardFieldValue,
  StudioCardFieldChange,
  StudioDraftReplacement,
  StudioPatch,
  StudioAgentFollowUp,
  StudioAgentAction,
} from '#model/contracts/studioAgent';
export {
  studioAgentToolNames,
  studioToolNamesByShape,
  isSpanRequiredTool,
  coerceStudioAgentAction,
} from '#model/contracts/studioAgent';
export type { AiProviderStatus, EntityKind } from '#model/contracts/aiTypes';
export type {
  StudioValidationState,
  StudioValidationVerdict,
  StudioValidationWarning,
} from '#model/contracts/studioValidation';
export type { CardCollectProposal, CardCollectProposalDraft } from '#model/records/cardCollect';
export { cardCollectProposalSchema, cardCollectProposalId } from '#model/records/cardCollect';
export type {
  CardViewLine,
  CardViewSection,
  CardView,
  CardViewBundle,
  CardViewLookup,
} from '#model/records/cardView';
export { groupStatementsBySection, buildCardView } from '#model/records/cardView';
export type { DisposableHandle } from '#model/records/disposableHandle';
export { findFirstJsonArray, extractCompleteObjectsFromJsonArray } from '#model/domain/jsonRepair';
export type { GenerationContractReadiness } from '#model/records/generationContractReadiness';
export type { ConfigValueOrigin } from '#model/records/configValueOrigin';
export type { CharacterRosterEntry, RelationListCharacter } from '#model/records/relationRoster';
export type { SceneListItem } from '#model/records/sceneList';
export type {
  SidebarCardSummary,
  CardPendingOrigin,
  CardPendingChangeView,
} from '#model/records/sidebarCards';
export {
  studioEntityKindSchema,
  studioEntitySchema,
  studioProposalStatusSchema,
  studioValidationStateSchema,
  studioValidationWarningSchema,
  studioValidationSchema,
  studioCardFieldChangeSchema,
  studioDraftReplacementSchema,
  studioPatchSchema,
  studioFollowUpTargetSchema,
  studioChatTurnSchema,
} from '#model/records/studioChat';
export type {
  StudioEntity,
  StudioTarget,
  StudioStageCard,
  StudioSceneStage,
  StudioCardStage,
  StudioStage,
  StudioProposalStatus,
  StudioFollowUpTarget,
  StudioUserTurn,
  StudioSayTurn,
  StudioAskTurn,
  StudioProposalTurn,
  StudioResultTurn,
  StudioChatTurn,
  StudioCreatableKind,
  StudioSessionSnapshot,
  StudioSessionSummary,
  StudioSessionSaveRequestPayload,
} from '#model/records/studioChat';
export { storyboardMessageProtocolVersion } from '#model/rpc/atoms';
export type {
  CardsListRequestPayload,
  CardsOpenRequestPayload,
  CardsDeleteRequestPayload,
  CardsListResponsePayload,
  CardsOpenResponsePayload,
  CardsDeleteResponsePayload,
  CardsViewerActionRequestPayload,
  CardsViewerActionResponsePayload,
  CardsPendingRequestPayload,
  CardsPendingListResponsePayload,
  CardsPendingSettleResponsePayload,
} from '#model/rpc/cards';
export {
  cardsListRequestPayloadSchema,
  cardsOpenRequestPayloadSchema,
  cardsDeleteRequestPayloadSchema,
  cardsListResponsePayloadSchema,
  cardsOpenResponsePayloadSchema,
  cardsDeleteResponsePayloadSchema,
  cardsViewerActionRequestPayloadSchema,
  cardsViewerActionResponsePayloadSchema,
  cardPendingOrigins,
  cardsPendingRequestPayloadSchema,
  cardsPendingListResponsePayloadSchema,
  cardsPendingSettleResponsePayloadSchema,
} from '#model/rpc/cards';
export type {
  ScenesListRequestPayload,
  ScenesListResponsePayload,
  ScenesOpenSceneRequestPayload,
  ScenesOpenDraftRequestPayload,
  ScenesGenerateDraftRequestPayload,
  ScenesOpenSceneResponsePayload,
  ScenesOpenDraftResponsePayload,
  ScenesGenerateDraftResponsePayload,
} from '#model/rpc/scenes';
export {
  scenesListRequestPayloadSchema,
  scenesListResponsePayloadSchema,
  scenesOpenSceneRequestPayloadSchema,
  scenesOpenDraftRequestPayloadSchema,
  scenesGenerateDraftRequestPayloadSchema,
  scenesOpenSceneResponsePayloadSchema,
  scenesOpenDraftResponsePayloadSchema,
  scenesGenerateDraftResponsePayloadSchema,
} from '#model/rpc/scenes';
export type {
  RelationsListRequestPayload,
  RelationsListResponsePayload,
} from '#model/rpc/relations';
export {
  relationsListRequestPayloadSchema,
  relationsListResponsePayloadSchema,
} from '#model/rpc/relations';
export type {
  AiProvidersListRequestPayload,
  AiProvidersCheckConnectionRequestPayload,
  AiGenerateRequestPayload,
  AiProvidersListResponsePayload,
  AiProvidersCheckConnectionResponsePayload,
  AiGenerateResponsePayload,
  AiGenerateStreamChunkEventPayload,
} from '#model/rpc/ai';
export {
  aiProvidersListRequestPayloadSchema,
  aiProvidersCheckConnectionRequestPayloadSchema,
  aiGenerateRequestPayloadSchema,
  aiGenerateStreamRequestPayloadSchema,
  aiProviderStatusSchema,
  aiProvidersListResponsePayloadSchema,
  aiProvidersCheckConnectionResponsePayloadSchema,
  aiGenerateResponsePayloadSchema,
  aiGenerateStreamResponsePayloadSchema,
  aiGenerateStreamChunkEventPayloadSchema,
} from '#model/rpc/ai';
export type {
  ProviderRuntimeConfig,
  SettingsConfigFiles,
  SettingsReadResponsePayload,
  SettingsReadRequestPayload,
  SettingsUpdateDefaultProviderRequestPayload,
  SettingsUpdateProviderModelRequestPayload,
  SettingsUpdateProviderBaseUrlRequestPayload,
  SettingsUpdateTaskAiConfigRequestPayload,
  SettingsUpdateSettingValueRequestPayload,
  SettingsMutationOkResponsePayload,
} from '#model/rpc/settings';
export {
  configValueOriginSchema,
  settingsReadResponsePayloadSchema,
  settingsReadRequestPayloadSchema,
  settingsUpdateDefaultProviderRequestPayloadSchema,
  settingsUpdateProviderModelRequestPayloadSchema,
  settingsUpdateProviderBaseUrlRequestPayloadSchema,
  settingsUpdateTaskAiConfigRequestPayloadSchema,
  settingsUpdateSettingValueRequestPayloadSchema,
  settingsMutationOkResponsePayloadSchema,
} from '#model/rpc/settings';
export type {
  SidebarRunnableCommand,
  WorkspaceRunCommandRequestPayload,
  WorkspaceRunCommandResponsePayload,
} from '#model/rpc/commands';
export {
  sidebarRunnableCommands,
  workspaceRunCommandRequestPayloadSchema,
  workspaceRunCommandResponsePayloadSchema,
} from '#model/rpc/commands';
export type {
  SecretsWriteApiKeyRequestPayload,
  SecretsWriteApiKeyResponsePayload,
  SecretsDeleteApiKeyRequestPayload,
  SecretsDeleteApiKeyResponsePayload,
} from '#model/rpc/secrets';
export {
  secretsWriteApiKeyRequestPayloadSchema,
  secretsWriteApiKeyResponsePayloadSchema,
  secretsDeleteApiKeyRequestPayloadSchema,
  secretsDeleteApiKeyResponsePayloadSchema,
} from '#model/rpc/secrets';
export type {
  NarratorSummary,
  GenerationContractSetting,
  ProjectReadContractRequestPayload,
  ProjectUpdateContractRequestPayload,
} from '#model/rpc/project';
export {
  projectReadContractRequestPayloadSchema,
  projectReadContractResponsePayloadSchema,
  projectUpdateContractRequestPayloadSchema,
  projectUpdateContractResponsePayloadSchema,
} from '#model/rpc/project';
export {
  studioTargetSchema,
  studioStageCardSchema,
  studioSceneStageSchema,
  studioCardStageRelationSchema,
  studioCardStageSchema,
  studioStageSchema,
  studioStageRequestPayloadSchema,
  studioStageResponsePayloadSchema,
  studioAgentToolNameSchema,
  studioChatSendRequestPayloadSchema,
  studioChatSendResponsePayloadSchema,
  studioChatCancelRequestPayloadSchema,
  studioCreatableKinds,
  studioCreateRequestPayloadSchema,
  studioCreateResponsePayloadSchema,
  studioCreatePendingRequestPayloadSchema,
  studioCreatePendingResponsePayloadSchema,
  studioChatCancelResponsePayloadSchema,
  studioProposalPreviewRequestPayloadSchema,
  studioProposalPreviewResponsePayloadSchema,
  studioProposalApplyRequestPayloadSchema,
  studioProposalApplyResponsePayloadSchema,
  studioFollowUpListRequestPayloadSchema,
  studioPendingFollowUpSchema,
  studioFollowUpListResponsePayloadSchema,
  studioFollowUpDismissRequestPayloadSchema,
  studioFollowUpDismissResponsePayloadSchema,
  studioFollowUpOpenRequestPayloadSchema,
  studioFollowUpOpenResponsePayloadSchema,
  studioChatProgressEventPayloadSchema,
  studioSessionSaveRequestPayloadSchema,
  studioSessionSaveResponsePayloadSchema,
  studioSessionListRequestPayloadSchema,
  studioSessionListResponsePayloadSchema,
  studioSessionLatestRequestPayloadSchema,
  studioSessionLatestResponsePayloadSchema,
  studioSessionLoadRequestPayloadSchema,
  studioSessionLoadResponsePayloadSchema,
} from '#model/rpc/studio';
export type {
  StudioStageRequestPayload,
  StudioStageResponsePayload,
  StudioAgentToolNameValue,
  StudioChatSendRequestPayload,
  StudioChatSendResponsePayload,
  StudioChatCancelRequestPayload,
  StudioCreateRequestPayload,
  StudioCreateResponsePayload,
  StudioCreatePendingRequestPayload,
  StudioCreatePendingResponsePayload,
  StudioChatCancelResponsePayload,
  StudioProposalPreviewRequestPayload,
  StudioProposalPreviewResponsePayload,
  StudioProposalApplyRequestPayload,
  StudioProposalApplyResponsePayload,
  StudioFollowUpListRequestPayload,
  StudioPendingFollowUp,
  StudioFollowUpListResponsePayload,
  StudioFollowUpDismissRequestPayload,
  StudioFollowUpDismissResponsePayload,
  StudioFollowUpOpenRequestPayload,
  StudioFollowUpOpenResponsePayload,
  StudioChatProgressEventPayload,
  StudioSessionSaveResponsePayload,
  StudioSessionListRequestPayload,
  StudioSessionListResponsePayload,
  StudioSessionLatestRequestPayload,
  StudioSessionLatestResponsePayload,
  StudioSessionLoadRequestPayload,
  StudioSessionLoadResponsePayload,
} from '#model/rpc/studio';
export type { UsageReadRequestPayload } from '#model/rpc/usage';
export { usageReadRequestPayloadSchema, usageReadResponsePayloadSchema } from '#model/rpc/usage';
export type {
  InterviewsStartRequestPayload,
  InterviewsSessionRequestPayload,
  InterviewsAnswerRequestPayload,
  InterviewsConfirmRequestPayload,
  InterviewsStartResponsePayload,
  InterviewsNextResponsePayload,
  InterviewsAnswerResponsePayload,
  InterviewsConfirmResponsePayload,
  InterviewsFinishResponsePayload,
} from '#model/rpc/interviews';
export {
  interviewsStartRequestPayloadSchema,
  interviewsSessionRequestPayloadSchema,
  interviewsAnswerRequestPayloadSchema,
  interviewsConfirmRequestPayloadSchema,
  interviewsStartResponsePayloadSchema,
  interviewsNextResponsePayloadSchema,
  interviewsAnswerResponsePayloadSchema,
  interviewsConfirmResponsePayloadSchema,
  interviewsFinishResponsePayloadSchema,
} from '#model/rpc/interviews';
export {
  storyboardRequestPayloadSchemas,
  storyboardResponsePayloadSchemas,
} from '#model/rpc/registry';
export type {
  StoryboardRequestMethod,
  StoryboardResponseMethod,
  StoryboardRequestPayload,
  StoryboardResponsePayload,
} from '#model/rpc/registry';
export type {
  StoryboardRequestMessage,
  StoryboardSuccessResponseMessage,
  StoryboardErrorResponseMessage,
  StoryboardMessageError,
} from '#model/rpc/envelope';
export {
  parseStoryboardRequestMessage,
  createStoryboardSuccessResponse,
  createStoryboardErrorResponse,
  isStoryboardRequestMethod,
} from '#model/rpc/envelope';
export type {
  RelationGraphInitialData,
  SidebarCardsInitialData,
  SidebarScenesInitialData,
  StudioInitialData,
} from '#model/rpc/initialData';
export type { NovelRunMode, NovelStageName } from '#model/records/novelRun';
export { novelRunModes, novelStageNames } from '#model/records/novelRun';
export type { SlopKind, SlopSeverity, SlopFinding, AnalyzeSlopOptions } from '#model/domain/slop';
export { analyzeSlop } from '#model/domain/slop';
export type { SlopPhraseList } from '#model/domain/slopPhrases';
export { slopPhrases } from '#model/domain/slopPhrases';
