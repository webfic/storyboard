import type { StoryUri } from "@storyboard/story-format"
import type { ISqlDatabase, ISqlDatabaseHost } from "@storyboard/story-host"
import { NodeSqlDatabaseHost } from "@storyboard/story-host-node"

export class MemorySqlDatabaseHost implements ISqlDatabaseHost {
  private readonly nodeHost: NodeSqlDatabaseHost = new NodeSqlDatabaseHost()
  private readonly inMemoryDatabaseUri: StoryUri = { fsPath: ":memory:" } as unknown as StoryUri

  public open(): Promise<ISqlDatabase> {
    return this.nodeHost.open(this.inMemoryDatabaseUri)
  }
}
