import type { BackgroundCard } from '#model/format/card';
import type { BackgroundFactConflict } from '#model/contracts/backgroundFactConflicts';

export interface IBackgroundFactConflictStore {
  load(card: BackgroundCard): Promise<readonly BackgroundFactConflict[] | undefined>;
  save(card: BackgroundCard, conflicts: readonly BackgroundFactConflict[]): Promise<void>;
}
