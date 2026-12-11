export {
  type INoteSourceProvider,
  type NoteLocation,
  NoteSourceError,
} from '#notes/ports/noteSource';
export { type NoteHttpFetch } from '#notes/stores/notionNoteSource';
export { NoteAbsorbRepository } from '#notes/stores/noteAbsorbRepository';
export { NoteSourceProvider } from '#notes/stores/noteSourceProvider';
export type { CollectedNotes, INoteSource } from '#notes/ports/noteSource';
export { applyNoteConsolidation, groupNoteConsolidationTargets, type NoteConsolidationOutcome, selectNoteConsolidationTargets } from '#notes/rules/noteCardConsolidation';
export { groupNotesIntoChunks, measureNoteAbsorbWorkload, type NoteAbsorbWorkload } from '#notes/rules/noteChunks';
