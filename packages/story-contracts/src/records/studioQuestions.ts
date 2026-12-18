export type StudioQuestionKind = 'scene' | 'chronology' | 'confirmation';

export interface StudioQuestionChoice {
  number: number;
  label: string;
}

export interface StudioQuestionPicks {
  mode: 'keep' | 'drop';
  items: string[];
}

export interface StudioQuestionView {
  kind: StudioQuestionKind;
  id: string;
  title: string;
  text: string;
  notes: string[];
  choices: StudioQuestionChoice[];
  writeHint?: string;
  picks?: StudioQuestionPicks;
}

export type StudioQuestionAnswer =
  | { kind: 'choice'; number: number }
  | { kind: 'written'; text: string }
  | { kind: 'picks'; numbers: number[] };

export type StudioQuestionScope = { kind: 'scene'; stem: string } | { kind: 'project' };

export interface StudioQuestionSet {
  questions: StudioQuestionView[];
  notes: string[];
}
