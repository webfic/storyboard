import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-host-node/src/nodeUri"
import { ManuscriptRpc } from "../../../../packages/story-rpc-host/src/manuscriptRpcHandlers"

const workspaceRoot = NodeUri.file("/ws")

function exportWith(source: unknown, { hasWork = true }: { hasWork?: boolean } = {}): Promise<unknown> {
  const rpc = new ManuscriptRpc({
    manuscript: { loadExportSource: vi.fn(async () => source) } as never,
    getProjectRoot: async (): Promise<NodeUri | undefined> => (hasWork ? workspaceRoot : undefined),
  })
  return rpc.handlers()["manuscript.export"]({})
}

describe("manuscript rpc", () => {
  it("hands over the assembled manuscript and the work's name", async () => {
    expect(await exportWith({ ok: true, kind: "ready", markdown: "# 달빛 서점", projectName: "달빛 서점" })).toEqual({
      isReady: true,
      projectName: "달빛 서점",
      markdown: "# 달빛 서점",
    })
  })

  it("says why there is nothing to hand over", async () => {
    expect(await exportWith({ ok: false, kind: "missing_volume" })).toEqual({ isReady: false, reason: "not-assembled" })
    expect(await exportWith({ ok: false, kind: "failed", message: "읽지 못했습니다" })).toEqual({
      isReady: false,
      reason: "failed",
      message: "읽지 못했습니다",
    })
    expect(await exportWith(undefined, { hasWork: false })).toEqual({ isReady: false, reason: "no-work" })
  })
})
