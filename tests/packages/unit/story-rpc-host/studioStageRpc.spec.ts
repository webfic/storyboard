import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-model/src/paths/nodeUri"
import { StudioStageRpc } from "../../../../packages/story-rpc-host/src/studioStageRpcHandlers"

const workspaceRoot = NodeUri.file("/ws")
const cardStage = { kind: "card", cardKind: "character", name: "서린" }

function stageRpc(root: NodeUri | undefined): { rpc: StudioStageRpc; readStage: ReturnType<typeof vi.fn> } {
  const readStage = vi.fn(async () => cardStage)
  const rpc = new StudioStageRpc({
    studio: { context: { readStage } } as never,
    getProjectRoot: async (): Promise<NodeUri | undefined> => root
  })
  return { rpc, readStage }
}

describe("studio stage rpc", () => {
  it("reads the stage of the entity the screen names", async () => {
    const { rpc, readStage } = stageRpc(workspaceRoot)

    const answer = await rpc.handlers()["studio.stage"]({ entity: { kind: "character", key: "seorin" } })

    expect(answer).toEqual({ stage: cardStage })
    expect(readStage).toHaveBeenCalledWith(
      workspaceRoot,
      expect.objectContaining({ entity: { kind: "character", key: "seorin" } })
    )
  })

  it("answers with no stage when nothing is picked or no work is open", async () => {
    expect(await stageRpc(workspaceRoot).rpc.handlers()["studio.stage"]({})).toEqual({})
    expect(
      await stageRpc(undefined).rpc.handlers()["studio.stage"]({ entity: { kind: "scene", key: "001-opening" } })
    ).toEqual({})
  })
})
