import { ProjectRepository } from '#planning/stores/projectRepository';
import type {
  IOutlineRepository,
  GeneratedSceneSeed,
  StoryboardProjectPaths,
  INarratorCardRepository,
} from '@storyboard/story-model';
import {
  type StoryUri,
  type ChapterPlan,
  type OutlineCharacterBrief,
  type OutlineSynopsis,
  type StoryboardProject,
  type NarratorCard,
  parseSynopsisMarkdown,
  writeSynopsisFile,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';
import {
  getStoryboardProjectPaths,
  type ICardRepository,
  type IChapterOutlineStore,
} from '@storyboard/story-model';
export class OutlineRepository implements IOutlineRepository {
  public constructor(
    private readonly fileSystem: IFileSystem,
    private readonly cards: ICardRepository,
    private readonly chapters: IChapterOutlineStore,
    private readonly narrators: INarratorCardRepository,
  ) {}

  public async hasExisting(workspaceRoot: StoryUri): Promise<boolean> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    return (
      (await this.fileSystem.exists(paths.outlineSynopsis)) ||
      (await this.fileSystem.exists(paths.outlineChapters))
    );
  }

  public async hasChapterPlan(workspaceRoot: StoryUri): Promise<boolean> {
    return await this.fileSystem.exists(getStoryboardProjectPaths(workspaceRoot).outlineChapters);
  }

  public async loadCharacterBriefs(
    workspaceRoot: StoryUri,
  ): Promise<readonly OutlineCharacterBrief[]> {
    return (await this.cards.loadRoster(workspaceRoot, ['character'])).characters.map((card) => ({
      id: card.id,
      name: card.name,
      role: card.role,
    }));
  }

  public async loadNarratorIds(workspaceRoot: StoryUri): Promise<readonly string[]> {
    const narrators: ReadonlyMap<string, NarratorCard> = await this.narrators.list(workspaceRoot);

    return [...narrators.keys()];
  }

  public async loadProject(workspaceRoot: StoryUri): Promise<StoryboardProject> {
    return await new ProjectRepository(this.fileSystem).read(
      getStoryboardProjectPaths(workspaceRoot).projectJson,
    );
  }

  public async loadChapterPlan(workspaceRoot: StoryUri): Promise<ChapterPlan> {
    return await this.chapters.load(workspaceRoot);
  }

  public async recordSeeded(
    workspaceRoot: StoryUri,
    plan: ChapterPlan,
    seeds: readonly GeneratedSceneSeed[],
  ): Promise<void> {
    await this.chapters.recordSeeded(workspaceRoot, plan, seeds);
  }

  public async loadSynopsis(workspaceRoot: StoryUri): Promise<OutlineSynopsis | undefined> {
    const synopsisUri: StoryUri = getStoryboardProjectPaths(workspaceRoot).outlineSynopsis;

    if (!(await this.fileSystem.exists(synopsisUri))) {
      return undefined;
    }

    return parseSynopsisMarkdown(
      new TextDecoder().decode(await this.fileSystem.readFile(synopsisUri)),
    );
  }

  public async saveSynopsis(workspaceRoot: StoryUri, synopsis: OutlineSynopsis): Promise<void> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    await this.fileSystem.createDirectory(paths.outlineDirectory);
    await writeSynopsisFile(paths.outlineSynopsis, this.fileSystem, synopsis);
  }

  public async save(
    workspaceRoot: StoryUri,
    synopsis: OutlineSynopsis,
    chapterPlan: ChapterPlan,
  ): Promise<StoryUri> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    await this.saveSynopsis(workspaceRoot, synopsis);
    await this.chapters.save(workspaceRoot, chapterPlan);
    return paths.outlineSynopsis;
  }
}
