import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-model/src/paths/nodeUri"
import { StudioCreateRpc } from "../../../../packages/story-rpc-host/src/studioCreateRpcHandlers"

const workspaceRoot = NodeUri.file("/ws")
const appliedEdit = { ok: true, kind: "applied", sessionId: "s", summary: "설명으로 채움", message: "" }

interface Harness {
  readonly rpc: StudioCreateRpc
  readonly create: ReturnType<typeof vi.fn>
}

function madeFromDescription(elementKind: string, key: string): () => Promise<unknown> {
  return async () => ({ ok: true, kind: "created", elementKind, key, uri: workspaceRoot, edit: appliedEdit })
}

function harness(
  studioCreate: (request: { kind?: string }) => Promise<unknown> = async (request) => ({
    ok: true,
    kind: "created",
    elementKind: request.kind,
    key: `new-${request.kind}`,
    uri: workspaceRoot,
    edit: appliedEdit
  })
): Harness {
  const create = vi.fn(studioCreate)
  const rpc = new StudioCreateRpc({
    studio: { create } as never,
    getProjectRoot: async (): Promise<NodeUri> => workspaceRoot
  })
  return { rpc, create }
}

describe("studio create rpc", () => {
  it("leaves the name of an asked kind to the engine and tells what it made", async () => {
    const { rpc, create } = harness()

    const result = await rpc.handlers()["studio.create"]({ kind: "character", description: "엘리아. 열일곱 전학생." })

    const request = create.mock.calls[0]?.[0] as Record<string, unknown>
    expect(request).toMatchObject({
      workspaceRoot,
      kind: "character",
      description: "엘리아. 열일곱 전학생.",
      shouldPropose: false
    })
    expect(request.name).toBeUndefined()
    expect(request.slug).toBeUndefined()
    expect(result).toEqual({ ok: true, message: "인물 new-character 를 만들었어요. 설명으로 채움" })
  })

  it("leaves the kind to the engine when none was asked and names the kind it made", async () => {
    const { rpc, create } = harness(madeFromDescription("background", "night-market"))

    const result = await rpc.handlers()["studio.create"]({ description: "자정에 닫는 항구 야시장" })

    const request = create.mock.calls[0]?.[0] as Record<string, unknown>
    expect(request).toMatchObject({ workspaceRoot, description: "자정에 닫는 항구 야시장", shouldPropose: false })
    expect("kind" in request).toBe(false)
    expect(result).toEqual({ ok: true, message: "배경 night-market 를 만들었어요. 설명으로 채움" })
  })

  it("passes a scene on as a scene", async () => {
    const { rpc, create } = harness()

    await rpc.handlers()["studio.create"]({ kind: "scene", description: "옥상에서 처음 마주친다" })

    expect(create.mock.calls[0]?.[0]).toMatchObject({ kind: "scene" })
  })

  it("answers with the engine's refusal when it could not read the kind", async () => {
    const refusal = "설명에서 인물인지 배경인지 읽지 못했어요. 이름과 함께 다시 적어 주시겠어요?"
    const { rpc } = harness(async () => ({ ok: false, kind: "failed", message: refusal }))

    const result = await rpc.handlers()["studio.create"]({ description: "무언가" })

    expect(result).toEqual({ ok: false, message: refusal })
  })
})
