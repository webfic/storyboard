export {
  type ApplyNoteAbsorbOutcome,
  type ApplyNoteAbsorbResult,
  ApplyNoteAbsorbUseCase,
} from '#notes/useCases/applyNoteAbsorbUseCase';
export { type CollectNotesResult, CollectNotesUseCase } from '#notes/useCases/collectNotesUseCase';
export {
  type NoteAbsorbEstimate,
  type PlanNoteAbsorbRequest,
  type PlanNoteAbsorbResult,
  PlanNoteAbsorbUseCase,
} from '#notes/useCases/planNoteAbsorbUseCase';
export {
  type INoteSourceProvider,
  type NoteLocation,
  NoteSourceError,
} from '#notes/useCases/noteSource';
export { type ExportNotesResult, ExportNotesUseCase } from '#notes/useCases/exportNotesUseCase';
export {
  type ApplySynopsisCandidateResult,
  SynopsisCandidateDesk,
} from '#notes/useCases/synopsisCandidateDesk';
export type {
  INoteAbsorbRepository,
  NoteSynopsisCandidate,
} from '#notes/ports/noteAbsorbRepository';
export { NotionExportNoteSource } from '#notes/stores/notionExportNoteSource';
export { type NoteHttpFetch, NotionNoteSource } from '#notes/stores/notionNoteSource';
export { ObsidianNoteSource } from '#notes/stores/obsidianNoteSource';
export { NoteManager, type NoteManagerDependencies } from '#notes/noteManager';
export {
  buildNoteStores,
  buildNotesModule,
  type NoteStores,
  type NoteStoresDependencies,
  type NotesModuleDependencies,
} from '#notes/notesModule';
export { NoteAbsorbRepository } from '#notes/stores/noteAbsorbRepository';
export { NoteSourceProvider } from '#notes/stores/noteSourceProvider';
