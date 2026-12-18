import { SceneContextReader } from '#app/memory/sceneContextReader';
import { SceneChronologyTeller, tellingOf } from '#app/chronology/sceneChronologyTeller';
import { ChronologyRepository } from '@storyboard/story-chronology';
import {
  computeSceneInputHash,
  deriveSceneGrounding,
  type ICardRepository,
  type IChapterSummaryLedger,
  type ISceneRepository,
  sceneContextPaths,
  sceneNarrationHashInput,
} from '@storyboard/story-model';
import type {
  StoryboardProjectPaths,
} from '@storyboard/story-model';
import { chronologyHashInput } from '@storyboard/story-chronology';
import {
  type BibleFact,
  type ChronologyHashInput,
  type ProjectFormat,
  type SceneContext,
  type SceneContextWorkspacePaths,
  type SceneFile,
  type StoryUri,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';

export interface SceneInputHasherDependencies {
  readonly fileSystem: IFileSystem;
  readonly cards: ICardRepository;
  readonly scenes: ISceneRepository;
  readonly summaries: IChapterSummaryLedger;
}

export interface SceneInputHashSettings {
  readonly format: ProjectFormat;
  readonly sceneBreakJoiner: string | undefined;
}

export function memoizeFileReads(fileSystem: IFileSystem): IFileSystem {
  const reads: Map<string, Promise<Uint8Array<ArrayBufferLike>>> = new Map<
    string,
    Promise<Uint8Array>
  >();

  return {
    readFile: (uri: StoryUri): Promise<Uint8Array> => {
      const cached: Promise<Uint8Array<ArrayBufferLike>> | undefined = reads.get(uri.path);
      if (cached) {
        return cached;
      }

      const pending: Promise<Uint8Array> = fileSystem.readFile(uri);
      reads.set(uri.path, pending);
      return pending;
    },
    writeFile: (uri, content) => fileSystem.writeFile(uri, content),
    createDirectory: (uri) => fileSystem.createDirectory(uri),
    exists: (uri) => fileSystem.exists(uri),
    listFileNames: (uri) => fileSystem.listFileNames(uri),
    readDirectory: (uri) => fileSystem.readDirectory(uri),
    delete: (uri) => fileSystem.delete(uri),
    modifiedTime: (uri) => fileSystem.modifiedTime(uri),
    isRealPathInside: (uri, root) => fileSystem.isRealPathInside(uri, root),
  };
}

export class SceneInputHasher {
  private readonly chronologyTeller: SceneChronologyTeller;

  public constructor(private readonly dependencies: SceneInputHasherDependencies) {
    this.chronologyTeller = new SceneChronologyTeller({
      chronology: new ChronologyRepository(dependencies.fileSystem),
      scenes: dependencies.scenes,
      cards: dependencies.cards,
    });
  }

  public async computeCurrent(
    paths: StoryboardProjectPaths,
    stem: string,
    settings: SceneInputHashSettings,
  ): Promise<string | undefined> {
    try {
      const scene: SceneFile | undefined = (
        await this.dependencies.scenes.find(paths.workspaceRoot, stem)
      )?.file;
      return scene === undefined ? undefined : await this.computeFor(paths, scene, settings);
    } catch {
      return undefined;
    }
  }

  private async computeFor(
    paths: StoryboardProjectPaths,
    scene: SceneFile,
    settings: SceneInputHashSettings,
  ): Promise<string> {
    const { fileSystem, cards, scenes, summaries } = this.dependencies;
    const reader: SceneContextReader = new SceneContextReader(fileSystem, cards, scenes, summaries);
    const ctxPaths: SceneContextWorkspacePaths = sceneContextPaths(paths);
    const context: SceneContext = await reader.build(ctxPaths, scene);
    const bibleFacts: readonly BibleFact[] = await reader.resolveBibleFacts(ctxPaths, context);
    const chronology: ChronologyHashInput | undefined = chronologyHashInput(
      tellingOf(await this.chronologyTeller.tell(paths.workspaceRoot, scene.stem)),
    );

    return computeSceneInputHash({
      sceneBody: context.scene.body,
      characters: context.characters,
      background: context.background,
      format: settings.format,
      bibleFacts,
      sceneBreakJoiner: settings.sceneBreakJoiner,
      grounding: deriveSceneGrounding(context.scene, context.background),
      narration: sceneNarrationHashInput(context.scene),
      ...(chronology === undefined ? {} : { chronology }),
    });
  }
}
