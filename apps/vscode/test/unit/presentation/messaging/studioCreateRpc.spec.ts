import * as vscode from "vscode"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { StudioCreateRpc } from "@/presentation/messaging/studioCreateRpcHandlers"
import { StudioLauncher } from "@/presentation/providers/studioLauncher"
import { commands } from "../../../../../../tests/packages/stubs/vscode"

const workspaceRoot = vscode.Uri.file("/ws")
const appliedEdit = { ok: true, kind: "applied", sessionId: "s", summary: "설명으로 채움", message: "" }

interface Harness {
  readonly rpc: StudioCreateRpc
  readonly create: ReturnType<typeof vi.fn>
  readonly mounted: ReturnType<typeof vi.fn>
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
  }),
  launcher = { takePendingKind: vi.fn(() => undefined) }
): Harness {
  const create = vi.fn(studioCreate)
  const mounted = vi.fn()
  const rpc = new StudioCreateRpc({
    studio: { create } as never,
    launcher,
    getProjectRoot: async (): Promise<vscode.Uri> => workspaceRoot,
    onWebviewMounted: mounted
  })
  return { rpc, create, mounted }
}

let opened: unknown[] = []

beforeEach(() => {
  opened = []
  vi.spyOn(commands, "executeCommand").mockImplementation(async (...args: unknown[]) => {
    opened.push(args)
    return undefined
  })
})

describe("studio create rpc", () => {
  it("leaves the name of an asked kind to the engine and opens the viewer it made", async () => {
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
    expect(opened[0]).toEqual([
      "vscode.openWith",
      vscode.Uri.file("/ws/character/new-character.card/card.yaml"),
      "storyboard.card"
    ])
  })

  it("leaves the kind to the engine when none was asked and opens the kind it made", async () => {
    const { rpc, create } = harness(madeFromDescription("background", "night-market"))

    const result = await rpc.handlers()["studio.create"]({ description: "자정에 닫는 항구 야시장" })

    const request = create.mock.calls[0]?.[0] as Record<string, unknown>
    expect(request).toMatchObject({ workspaceRoot, description: "자정에 닫는 항구 야시장", shouldPropose: false })
    expect("kind" in request).toBe(false)
    expect(result).toEqual({ ok: true, message: "배경 night-market 를 만들었어요. 설명으로 채움" })
    expect(opened[0]).toEqual([
      "vscode.openWith",
      vscode.Uri.file("/ws/background/night-market.card/card.yaml"),
      "storyboard.card"
    ])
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
    expect(opened).toEqual([])
  })

  it("hands the pending + request to the studio once it is mounted", async () => {
    const launcher = new StudioLauncher()
    await launcher.requestCreate("scene")
    const { rpc, mounted } = harness(undefined, launcher)

    expect(await rpc.handlers()["studio.create.pending"]({})).toEqual({ kind: "scene" })
    expect(await rpc.handlers()["studio.create.pending"]({})).toEqual({})
    expect(mounted).toHaveBeenCalledTimes(2)
    expect(opened[0]).toEqual(["storyboard.studioView.focus"])
  })
})
