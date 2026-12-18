import {
  createWorkspaceRunLockRecord,
  isWorkspaceRunLockStale,
  workspaceRunLockOwners,
  workspaceRunLockTiming,
  type WorkspaceRunLockHolder,
  type WorkspaceRunLockOwner,
  type WorkspaceRunLockRecord,
} from '@storyboard/story-model';

import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IHostProcess, SqlRow } from '@storyboard/story-host';
import type { CacheDatabase } from '@storyboard/story-cache';

export interface WorkspaceRunLock {
  readonly record: WorkspaceRunLockRecord;
  release(): Promise<void>;
}

export type AcquireWorkspaceRunLockResult =
  | { readonly ok: true; readonly lock: WorkspaceRunLock }
  | { readonly ok: false; readonly heldBy: WorkspaceRunLockRecord };

export interface RunLockStoreDependencies {
  readonly database: CacheDatabase;
  readonly hostProcess: IHostProcess;
  readonly now?: () => Date;
  readonly isHolderGone?: (record: WorkspaceRunLockRecord) => boolean;
}

const lockSlot: number = 1;

function isRunLockOwner(value: string): value is WorkspaceRunLockOwner {
  return (workspaceRunLockOwners as readonly string[]).includes(value);
}

function toRunLockRecord(row: SqlRow): WorkspaceRunLockRecord | undefined {
  const owner: string = String(row.owner);
  if (!isRunLockOwner(owner)) {
    return undefined;
  }

  return {
    ...createWorkspaceRunLockRecord(
      { owner, label: String(row.label), pid: Number(row.pid), hostname: String(row.hostname) },
      String(row.token),
      new Date(String(row.acquired_at)),
    ),
    heartbeatAt: String(row.heartbeat_at),
  };
}

export class RunLockStore {
  private readonly now: () => Date;
  private readonly isHolderGone: (record: WorkspaceRunLockRecord) => boolean;

  public constructor(private readonly dependencies: RunLockStoreDependencies) {
    this.now = dependencies.now ?? ((): Date => new Date());
    this.isHolderGone = dependencies.isHolderGone ?? this.isHolderGoneFromThisMachine;
  }

  private readonly isHolderGoneFromThisMachine = (record: WorkspaceRunLockRecord): boolean => {
    const { hostProcess } = this.dependencies;
    return record.hostname === hostProcess.hostname && !hostProcess.isRunning(record.pid);
  };

  public readHolder(): WorkspaceRunLockRecord | undefined {
    const row: SqlRow | undefined = this.dependencies.database.first(
      'SELECT * FROM lock WHERE slot = ?',
      [lockSlot],
    );
    const record: WorkspaceRunLockRecord | undefined =
      row === undefined ? undefined : toRunLockRecord(row);
    const hasLiveHolder: boolean =
      record !== undefined &&
      !isWorkspaceRunLockStale(record, this.now()) &&
      !this.isHolderGone(record);

    return hasLiveHolder ? record : undefined;
  }

  public acquire(holder: WorkspaceRunLockHolder): AcquireWorkspaceRunLockResult {
    return this.dependencies.database.transaction((): AcquireWorkspaceRunLockResult => {
      const existing: WorkspaceRunLockRecord | undefined = this.readHolder();
      if (existing !== undefined) {
        return { ok: false, heldBy: existing };
      }

      const record: WorkspaceRunLockRecord = createWorkspaceRunLockRecord(
        holder,
        crypto.randomUUID(),
        this.now(),
      );
      this.writeRecord(record);

      return { ok: true, lock: this.holdLock(record) };
    });
  }

  public heartbeat(token: string): void {
    this.dependencies.database.run(
      'UPDATE lock SET heartbeat_at = ? WHERE slot = ? AND token = ?',
      [this.now().toISOString(), lockSlot, token],
    );
  }

  public release(token: string): void {
    this.dependencies.database.run('DELETE FROM lock WHERE slot = ? AND token = ?', [
      lockSlot,
      token,
    ]);
  }

  private writeRecord(record: WorkspaceRunLockRecord): void {
    this.dependencies.database.run(
      `INSERT OR REPLACE INTO lock (slot, token, owner, label, pid, hostname, acquired_at, heartbeat_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lockSlot,
        record.token,
        record.owner,
        record.label,
        record.pid,
        record.hostname,
        record.acquiredAt,
        record.heartbeatAt,
      ],
    );
  }

  private holdLock(record: WorkspaceRunLockRecord): WorkspaceRunLock {
    let isReleased: boolean = false;
    const heartbeatTimer: DisposableHandle = this.dependencies.hostProcess.repeatInBackground(
      workspaceRunLockTiming.heartbeatIntervalMs,
      (): void => {
        if (isReleased) {
          return;
        }
        if (!this.dependencies.database.isOpen) {
          isReleased = true;
          heartbeatTimer.dispose();
          return;
        }

        this.heartbeat(record.token);
      },
    );

    return {
      record,
      release: async (): Promise<void> => {
        if (isReleased) {
          return;
        }

        isReleased = true;
        heartbeatTimer.dispose();
        this.release(record.token);
      },
    };
  }
}
