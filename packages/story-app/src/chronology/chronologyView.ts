import type { ChronologyFinding, ChronologyProposal, ChronologyTable } from '@storyboard/story-chronology';
import type { StoryChronology, StoryUri } from '@storyboard/story-format';

export interface ChronologyView {
  readonly exists: boolean;
  readonly chronology: StoryChronology;
  readonly table: ChronologyTable;
  readonly findings: readonly ChronologyFinding[];
  readonly names: ReadonlyMap<string, string>;
  readonly characterIdOf: (reference: string) => string | undefined;
  readonly sceneIdOf: (reference: string) => string | undefined;
}

export type ChronologyEditResult =
  | { readonly ok: true; readonly view: ChronologyView }
  | { readonly ok: false; readonly message: string };

export interface IChronologyRecords {
  view(workspaceRoot: StoryUri): Promise<ChronologyView>;
  moveEventToScene(workspaceRoot: StoryUri, id: string, scene: string, isPast: boolean): Promise<ChronologyEditResult>;
  takeProposal(workspaceRoot: StoryUri, proposal: ChronologyProposal): Promise<ChronologyEditResult>;
}
