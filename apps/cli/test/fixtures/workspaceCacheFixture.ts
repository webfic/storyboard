import { ChapterOutlineStore, WorkspaceScenes } from '@storyboard/story-scenes';
import { ChapterSummaryLedger } from '@storyboard/story-memory';
import { ProjectRepository } from '@storyboard/story-planning';
import { WorkspaceRunLocks } from '@storyboard/story-workspace';
import { WorkspaceStores } from '@storyboard/story-cache';
import { WorkspaceCards } from '@storyboard/story-cards';
import { WorkspaceCaches } from '@storyboard/story-cache';
import {
  createWorkspaceRunLockRecord,
  type ChapterSummary,
  type WorkspaceRunLockHolder,
  type WorkspaceRunLockRecord,
} from '@storyboard/story-model';
import { NodeUri } from '@storyboard/story-host-node';
import {
  mainThreadId,
  parseChapterPlan,
} from '@storyboard/story-format';
import { NodeFileSystem, NodeHostProcess, NodeSqlDatabaseHost } from '@storyboard/story-host-node';

export function createWorkspaceCaches(): WorkspaceCaches {
  return new WorkspaceCaches({ host: new NodeSqlDatabaseHost(), fileSystem: new NodeFileSystem() });
}

export function createWorkspaceRunLocks(
  caches: WorkspaceCaches,
  now?: () => Date,
): WorkspaceRunLocks {
  return new WorkspaceRunLocks({
    caches,
    hostProcess: new NodeHostProcess(),
    ...(now === undefined ? {} : { now }),
  });
}

export async function plantRunLock(
  caches: WorkspaceCaches,
  workspace: string,
  holder: WorkspaceRunLockHolder,
  heartbeatAt: Date,
  token: string = 'extension-token',
): Promise<WorkspaceRunLockRecord> {
  const record: WorkspaceRunLockRecord = createWorkspaceRunLockRecord(holder, token, heartbeatAt);
  const database = await caches.open(NodeUri.file(workspace));
  database.run(
    `INSERT OR REPLACE INTO lock (slot, token, owner, label, pid, hostname, acquired_at, heartbeat_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.token,
      record.owner,
      record.label,
      record.pid,
      record.hostname,
      record.acquiredAt,
      record.heartbeatAt,
    ],
  );
  return record;
}

export async function readRunLockToken(
  caches: WorkspaceCaches,
  workspace: string,
): Promise<string | undefined> {
  const database = await caches.open(NodeUri.file(workspace));
  const row = database.first('SELECT token FROM lock WHERE slot = 1');
  return row === undefined ? undefined : String(row.token);
}

export function createWorkspaceCards(caches: WorkspaceCaches): WorkspaceCards {
  return new WorkspaceCards({ fileSystem: new NodeFileSystem(), caches });
}

export function createWorkspaceScenes(caches: WorkspaceCaches): WorkspaceScenes {
  return new WorkspaceScenes({
    fileSystem: new NodeFileSystem(),
    caches,
    cards: createWorkspaceCards(caches),
  });
}

export function createWorkspaceStores(caches: WorkspaceCaches): WorkspaceStores {
  return new WorkspaceStores({ caches });
}

export function createChapterSummaryLedger(caches: WorkspaceCaches): ChapterSummaryLedger {
  const fileSystem: NodeFileSystem = new NodeFileSystem();
  return new ChapterSummaryLedger({
    caches,
    chapters: new ChapterOutlineStore({ fileSystem, scenes: createWorkspaceScenes(caches), caches }),
    project: new ProjectRepository(fileSystem),
  });
}

export async function writeChapterSummaries(
  workspace: string,
  summaries: readonly ChapterSummary[],
): Promise<void> {
  const caches: WorkspaceCaches = createWorkspaceCaches();
  try {
    await createChapterSummaryLedger(caches).write(NodeUri.file(workspace), mainThreadId, summaries);
  } finally {
    await caches.closeAll();
  }
}

export async function writeUnseededChapterPlan(workspace: string, chapterPlanYaml: string): Promise<void> {
  const caches: WorkspaceCaches = createWorkspaceCaches();
  try {
    await new ChapterOutlineStore({
      fileSystem: new NodeFileSystem(),
      scenes: createWorkspaceScenes(caches),
      caches,
    }).save(NodeUri.file(workspace), parseChapterPlan(chapterPlanYaml));
  } finally {
    await caches.closeAll();
  }
}
