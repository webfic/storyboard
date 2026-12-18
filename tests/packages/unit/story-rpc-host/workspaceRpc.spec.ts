import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-host-node/src/nodeUri"
import { WorkspaceRpc } from "../../../../packages/story-rpc-host/src/workspaceRpcHandlers"

const folder = NodeUri.file("/new-work")

interface WorkspaceRpcUnderTest {
  readonly handlers: ReturnType<WorkspaceRpc["handlers"]>
  readonly create: ReturnType<typeof vi.fn>
  readonly onWorkCreated: ReturnType<typeof vi.fn>
}

function workspaceRpc({ hasFolder = true }: { hasFolder?: boolean } = {}): WorkspaceRpcUnderTest {
  const create = vi.fn(async (request: { name: string }) => ({ project: { name: request.name }, createdNarrators: [] }))
  const onWorkCreated = vi.fn()
  const rpc = new WorkspaceRpc({
    workspace: { create } as never,
    getNewWorkFolder: (): NodeUri | undefined => (hasFolder ? folder : undefined),
    onWorkCreated,
  })
  return { handlers: rpc.handlers(), create, onWorkCreated }
}

describe("workspace rpc", () => {
  it("creates the work in the chosen folder with the contract the writer gave", async () => {
    const { handlers, create, onWorkCreated } = workspaceRpc()

    const created = await handlers["workspace.create"]({
      name: "달빛 서점",
      genre: "드라마",
      audience: "성인 독자",
      pov: "third-limited",
      targetWordCount: 100000,
      concept: "헌책방 점장이 매일 밤 같은 책을 찾는 손님의 사연을 쫓는다",
    })

    expect(created).toEqual({ name: "달빛 서점" })
    expect(create).toHaveBeenCalledWith({
      workspaceRoot: folder,
      name: "달빛 서점",
      setting: {
        tags: [],
        prohibitions: [],
        styleConstraints: [],
        qualityCriteria: [],
        genre: "드라마",
        audience: "성인 독자",
        pov: "third-limited",
        targetWordCount: 100000,
        concept: "헌책방 점장이 매일 밤 같은 책을 찾는 손님의 사연을 쫓는다",
      },
      narratorCards: [],
    })
    expect(onWorkCreated).toHaveBeenCalledTimes(1)
  })

  it("lays the composition preset over the contract", async () => {
    const { handlers, create } = workspaceRpc()

    await handlers["workspace.create"]({ name: "네 개의 밤", composition: "omnibus" })

    const request = create.mock.calls[0][0] as { setting: { composition?: string; threads?: Record<string, unknown> } }
    expect(request.setting.composition).toBe("omnibus")
    expect(Object.keys(request.setting.threads ?? {}).length).toBeGreaterThan(1)
  })

  it("refuses when no new-work folder is open", async () => {
    const { handlers, create, onWorkCreated } = workspaceRpc({ hasFolder: false })

    await expect(handlers["workspace.create"]({ name: "x" })).rejects.toThrow("새 작품을 만들 폴더가 열려 있지 않습니다")
    expect(create).not.toHaveBeenCalled()
    expect(onWorkCreated).not.toHaveBeenCalled()
  })
})
