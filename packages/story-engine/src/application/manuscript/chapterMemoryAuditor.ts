import type { IDraftRepository } from '#engine/application/drafts/draftRepositories';
import type { IProjectRepository } from '@storyboard/story-planning';
import type { IChapterOutlineStore } from '@storyboard/story-scenes';
import type { IChapterSummaryLedger } from '#engine/application/manuscript/manuscriptRepositories';
import {
  assembleManuscript,
  auditChapterSummaries,
  buildChapterSummariesMarkdown,
  computeDraftBodyHash,
  formatChapterSummaryStaleWarning,
} from '@storyboard/story-model';
import type {
  AssembledManuscript,
  ChapterSummary,
  ChapterSummaryAudit,
  StoryboardProject,
  StoryboardProjectPaths,
} from '@storyboard/story-model';
import type { IFileSystem } from '@storyboard/story-host';

export interface ChapterSummaryAuditRequest {
  readonly fileSystem: IFileSystem;
  readonly chapterOutlines: IChapterOutlineStore;
  readonly chapterSummaryLedger: IChapterSummaryLedger;
  readonly project: IProjectRepository;
  readonly drafts: IDraftRepository;
  readonly paths: StoryboardProjectPaths;
}

export interface ChapterMemoryAudit {
  readonly audit: ChapterSummaryAudit;
  readonly staleWarning: string | undefined;
  readonly projectName: string;
  readonly needsMarking: boolean;
}

const emptyAudit: ChapterSummaryAudit = {
  summaries: [],
  staleChapterTitles: [],
  unsealedChapterTitles: [],
};

const idleAudit: ChapterMemoryAudit = {
  audit: emptyAudit,
  staleWarning: undefined,
  projectName: '',
  needsMarking: false,
};

export class ChapterMemoryAuditor {
  public constructor(private readonly request: ChapterSummaryAuditRequest) {}

  public async audit(): Promise<ChapterMemoryAudit> {
    const { fileSystem, paths } = this.request;

    if (!(await fileSystem.exists(paths.outlineChapters))) {
      return idleAudit;
    }

    try {
      const summaries: ChapterSummary[] = await this.request.chapterSummaryLedger.read(
        paths.workspaceRoot,
        paths.threadId,
      );

      if (summaries.length === 0) {
        return idleAudit;
      }

      const project: StoryboardProject = await this.request.project.read(paths.projectJson);
      const audit: ChapterSummaryAudit = auditChapterSummaries(
        summaries,
        await this.collectCurrentChapterHashes(project.name),
      );

      return {
        audit,
        staleWarning: formatChapterSummaryStaleWarning(audit),
        projectName: project.name,
        needsMarking:
          buildChapterSummariesMarkdown(project.name, audit.summaries) !==
          buildChapterSummariesMarkdown(project.name, summaries),
      };
    } catch {
      return idleAudit;
    }
  }

  public async markStale(audit: ChapterMemoryAudit): Promise<void> {
    if (!audit.needsMarking) {
      return;
    }

    await this.request.chapterSummaryLedger.write(
      this.request.paths.workspaceRoot,
      this.request.paths.threadId,
      audit.audit.summaries,
    );
  }

  public async collectCurrentChapterHashes(projectName: string): Promise<Map<string, string>> {
    const { paths, chapterOutlines, drafts } = this.request;
    const [plan, draftsByOrder] = await Promise.all([
      chapterOutlines.load(paths.workspaceRoot),
      drafts.collectByOrder(paths, { warn: (): void => undefined }),
    ]);
    const manuscript: AssembledManuscript = assembleManuscript({
      draftsByOrder,
      plan,
      projectName,
    });

    return new Map(
      manuscript.chapters.map((chapter) => [
        chapter.chapterTitle,
        computeDraftBodyHash(chapter.markdown),
      ]),
    );
  }
}
