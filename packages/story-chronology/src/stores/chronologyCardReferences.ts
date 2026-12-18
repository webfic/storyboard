import type {
  CardReferenceRemoval,
  IChronologyRepository,
  ICardReferenceHolder,
} from '@storyboard/story-model';
import { STORYBOARD_RELATIVE_PATHS, type StoryChronology, type StoryUri } from '@storyboard/story-format';

import { removeCardFromChronology, type ChronologyRemoval } from '#chronology/rules/chronologyEdits';

const untouched: CardReferenceRemoval = { referencingPaths: [], droppedLines: [], writes: [] };

export class ChronologyCardReferences implements ICardReferenceHolder {
  public constructor(private readonly chronology: IChronologyRepository) {}

  public async planCardRemoval(workspaceRoot: StoryUri, cardId: string): Promise<CardReferenceRemoval> {
    const stored: StoryChronology | undefined = await this.chronology.read(workspaceRoot);
    const removal: ChronologyRemoval | undefined =
      stored === undefined ? undefined : removeCardFromChronology(stored, cardId);
    if (removal === undefined) {
      return untouched;
    }

    const path: string = STORYBOARD_RELATIVE_PATHS.chronology;
    return {
      referencingPaths: [path],
      droppedLines: removal.events.map((event) => ({ path, value: `사건 ${event} 에서 이 카드를 뺍니다` })),
      writes: [(): Promise<void> => this.chronology.write(workspaceRoot, removal.chronology)],
    };
  }
}
