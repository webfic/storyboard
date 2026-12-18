import sqlite3InitModule, {
  type Database,
  type SAHPoolUtil,
  type Sqlite3Static,
  type SqlValue as WasmSqlValue,
} from '@sqlite.org/sqlite-wasm';
import type { StoryUri } from '@storyboard/story-format';
import type { ISqlDatabase, ISqlDatabaseHost, SqlRow, SqlValue } from '@storyboard/story-host';

export type SqliteDatabaseOpener = (path: string) => Database;

function toSqlValue(value: WasmSqlValue): SqlValue {
  if (typeof value === 'bigint') {
    return Number(value);
  }
  return typeof value === 'string' || typeof value === 'number' ? value : null;
}

function toSqlRow(row: Record<string, WasmSqlValue>): SqlRow {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]: [string, WasmSqlValue]): [string, SqlValue] => [key, toSqlValue(value)]),
  );
}

class SqliteWasmDatabase implements ISqlDatabase {
  public constructor(private readonly database: Database) {}

  public execute(sql: string): void {
    this.database.exec(sql);
  }

  public run(sql: string, parameters: readonly SqlValue[] = []): void {
    this.database.exec({ sql, bind: [...parameters] });
  }

  public all(sql: string, parameters: readonly SqlValue[] = []): readonly SqlRow[] {
    return this.database
      .exec({ sql, bind: [...parameters], rowMode: 'object', returnValue: 'resultRows' })
      .map(toSqlRow);
  }

  public close(): void {
    this.database.close();
  }
}

export class SqliteWasmDatabaseHost implements ISqlDatabaseHost {
  public constructor(private readonly openDatabase: SqliteDatabaseOpener) {}

  public static async inOriginPrivateFileSystem(poolName: string): Promise<SqliteWasmDatabaseHost> {
    const sqlite3: Sqlite3Static = await sqlite3InitModule();
    const pool: SAHPoolUtil = await sqlite3.installOpfsSAHPoolVfs({ name: poolName });
    return new SqliteWasmDatabaseHost((path: string): Database => new pool.OpfsSAHPoolDb(path));
  }

  public async open(uri: StoryUri): Promise<ISqlDatabase> {
    return new SqliteWasmDatabase(this.openDatabase(uri.path));
  }
}
