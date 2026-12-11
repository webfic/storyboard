export {
  type INoteSourceProvider,
  type NoteLocation,
  NoteSourceError,
} from '#notes/useCases/noteSource';
export { NotionExportNoteSource } from '#notes/stores/notionExportNoteSource';
export { type NoteHttpFetch, NotionNoteSource } from '#notes/stores/notionNoteSource';
export { ObsidianNoteSource } from '#notes/stores/obsidianNoteSource';
export {
  buildNoteStores,
  type NoteStores,
  type NoteStoresDependencies,
} from '#notes/notesModule';
export { NoteAbsorbRepository } from '#notes/stores/noteAbsorbRepository';
export { NoteSourceProvider } from '#notes/stores/noteSourceProvider';
export type { CollectedNotes, INoteSource } from '#notes/useCases/noteSource';
export { applyNoteConsolidation, groupNoteConsolidationTargets, type NoteConsolidationOutcome, selectNoteConsolidationTargets } from '#notes/rules/noteCardConsolidation';
export { groupNotesIntoChunks, measureNoteAbsorbWorkload, type NoteAbsorbWorkload } from '#notes/rules/noteChunks';
