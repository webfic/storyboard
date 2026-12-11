import type { BackgroundCard } from '@storyboard/story-format';
import type { BackgroundFactConflict } from '#model/contracts/backgroundFactConflicts';

export interface IBackgroundFactConflictStore {
  load(card: BackgroundCard): Promise<readonly BackgroundFactConflict[] | undefined>;
  save(card: BackgroundCard, conflicts: readonly BackgroundFactConflict[]): Promise<void>;
}
