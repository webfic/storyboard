export type NoteSourceKind = 'obsidian' | 'notion' | 'notion-export';

const noteSourcePrefix: string = 'note:';

export function describeNoteSource(kind: NoteSourceKind, noteId: string | undefined): string {
  if (kind !== 'obsidian') {
    return `${noteSourcePrefix}notion`;
  }

  return noteId === undefined ? `${noteSourcePrefix}obsidian` : `${noteSourcePrefix}obsidian/${noteId}`;
}

export type NoteOrigin = 'tree' | 'link';

export interface NoteDocument {
  id: string;
  title: string;
  path: string[];
  body: string;
  origin: NoteOrigin;
}

export interface SkippedNote {
  label: string;
  reason: string;
}

export interface NoteBundle {
  kind: NoteSourceKind;
  location: string;
  collectedAt: string;
  notes: NoteDocument[];
  skipped: SkippedNote[];
}

