import type { StoryUri } from '@storyboard/story-model';

export type SessionKind = 'studio' | 'interview' | 'absorb';

export interface SessionRecord {
  readonly id: string;
  readonly kind: SessionKind;
  readonly elementId?: string;
  readonly openedAt: string;
  readonly updatedAt: string;
  readonly closedAt?: string;
  readonly pendingCount: number;
  readonly data: unknown;
}

export interface SaveSessionRequest {
  readonly id: string;
  readonly kind: SessionKind;
  readonly elementId?: string;
  readonly openedAt: string;
  readonly data: unknown;
  readonly pendingCount: number;
}

export interface UpdateSessionRequest {
  readonly data: unknown;
  readonly pendingCount: number;
}

export interface ISessionStore {
  save(request: SaveSessionRequest): void;
  update(sessionId: string, request: UpdateSessionRequest): void;
  listForElement(elementId: string): readonly SessionRecord[];
  listByKind(kind: SessionKind): readonly SessionRecord[];
  listWithPending(): readonly SessionRecord[];
}

export interface SceneDraftCheckpointRow {
  readonly id: string;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly data: string;
}

export interface IRunStore {
  saveSceneDraftCheckpoint(row: SceneDraftCheckpointRow): void;
  findSceneDraftCheckpoint(id: string): string | undefined;
  removeSceneDraftCheckpoint(id: string): void;
}

export interface IDraftRevisionStore {
  keepBeforeOverwrite(sceneId: string, draftRelativePath: string): Promise<string | undefined>;
  list(sceneId: string): Promise<readonly string[]>;
}

export interface IWorkspaceStores {
  openSessions(workspaceRoot: StoryUri): Promise<ISessionStore>;
  openRuns(workspaceRoot: StoryUri): Promise<IRunStore>;
  openDraftRevisions(workspaceRoot: StoryUri): IDraftRevisionStore;
}
