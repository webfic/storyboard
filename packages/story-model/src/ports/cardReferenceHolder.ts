import type { StoryUri } from '@storyboard/story-format';

export interface CardRemovalLine {
  readonly path: string;
  readonly value: string;
}

export type PlannedWrite = () => Promise<void>;

export interface CardReferenceRemoval {
  readonly referencingPaths: readonly string[];
  readonly droppedLines: readonly CardRemovalLine[];
  readonly writes: readonly PlannedWrite[];
}

export interface ICardReferenceHolder {
  planCardRemoval(workspaceRoot: StoryUri, cardId: string): Promise<CardReferenceRemoval>;
}
