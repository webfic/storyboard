import {
  removeCardFromLines,
  removeCardFromScene,
  type CardLineRemoval,
  type SceneCardRemoval,
  type SceneStoryState,
  type Statement,
  type StoryStateStatement,
  type StoryStructure,
  type StoryUri,
} from '@storyboard/story-model';

import type {
  CardReferenceRemoval,
  CardRemovalLine,
  ICardReferenceHolder,
  PlannedWrite,
} from '@storyboard/story-cards';
import type {
  ISceneRepository,
  SceneRoster,
  SceneRosterEntry,
} from '#engine/application/drafts/draftRepositories';

export interface SceneCardReferencesDependencies {
  readonly scenes: ISceneRepository;
}

interface SceneRemovalWork {
  readonly referencingPaths: string[];
  readonly droppedLines: CardRemovalLine[];
  readonly writes: PlannedWrite[];
}

export class SceneCardReferences implements ICardReferenceHolder {
  public constructor(private readonly dependencies: SceneCardReferencesDependencies) {}

  public async planCardRemoval(
    workspaceRoot: StoryUri,
    cardId: string,
  ): Promise<CardReferenceRemoval> {
    const work: SceneRemovalWork = { referencingPaths: [], droppedLines: [], writes: [] };
    const scenes: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    for (const entry of scenes.entries) {
      this.planSceneBundle(workspaceRoot, entry, cardId, work);
      await this.planSceneState(workspaceRoot, entry, cardId, work);
    }
    this.planStructure(workspaceRoot, scenes.structure, cardId, work);

    return work;
  }

  private planSceneBundle(
    root: StoryUri,
    entry: SceneRosterEntry,
    cardId: string,
    work: SceneRemovalWork,
  ): void {
    const removal: SceneCardRemoval = removeCardFromScene(
      entry.content.header,
      entry.content.beats,
      cardId,
    );
    const statements: CardLineRemoval<Statement> = removeCardFromLines(
      entry.content.statements,
      cardId,
      { shouldDropAboutLines: true },
    );
    if (!removal.hasChanged && !statements.hasChanged) {
      return;
    }

    work.referencingPaths.push(entry.path);
    work.droppedLines.push(...statements.dropped.map((line) => ({ path: entry.path, value: line.value })));
    work.writes.push(() =>
      this.dependencies.scenes.rewriteContent(root, entry, {
        ...entry.content,
        header: removal.header,
        beats: removal.beats,
        statements: statements.lines,
      }),
    );
  }

  private async planSceneState(
    root: StoryUri,
    entry: SceneRosterEntry,
    cardId: string,
    work: SceneRemovalWork,
  ): Promise<void> {
    const state: SceneStoryState | undefined = await this.dependencies.scenes.readState(
      root,
      entry.file.stem,
    );
    if (state === undefined) {
      return;
    }

    const removal: CardLineRemoval<StoryStateStatement> = removeCardFromLines(
      state.statements,
      cardId,
      { shouldDropAboutLines: false },
    );
    if (!removal.hasChanged) {
      return;
    }

    const statePath: string = `${entry.path}/state.yaml`;
    work.referencingPaths.push(statePath);
    work.droppedLines.push(...removal.dropped.map((line) => ({ path: statePath, value: line.value })));
    work.writes.push(() =>
      this.dependencies.scenes.writeState(root, entry.file.stem, {
        ...state,
        statements: removal.lines,
      }),
    );
  }

  private planStructure(
    root: StoryUri,
    structure: StoryStructure,
    cardId: string,
    work: SceneRemovalWork,
  ): void {
    if (!structure.scenes.some((entry) => entry.narrator === cardId)) {
      return;
    }

    work.referencingPaths.push('.storyboard/structure.yaml');
    work.writes.push(() =>
      this.dependencies.scenes.writeStructure(root, {
        ...structure,
        scenes: structure.scenes.map((entry) => {
          if (entry.narrator !== cardId) {
            return entry;
          }
          const { narrator: _narrator, ...rest } = entry;
          return rest;
        }),
      }),
    );
  }
}
