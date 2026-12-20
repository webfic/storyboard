import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-host-node/src/nodeUri"
import { DraftRpc } from "../../../../packages/story-rpc-host/src/draftRpcHandlers"

const workspaceRoot = NodeUri.file("/ws")

interface DraftRpcUnderTest {
  readonly handlers: ReturnType<DraftRpc["handlers"]>
  readonly drafts: Record<string, ReturnType<typeof vi.fn>>
  readonly novel: { listChapters: ReturnType<typeof vi.fn> }
}

function draftRpc(
  overrides: Record<string, unknown> = {},
  { hasWork = true }: { hasWork?: boolean } = {}
): DraftRpcUnderTest {
  const root: NodeUri | undefined = hasWork ? workspaceRoot : undefined
  const drafts = {
    readDraft: vi.fn(async () => undefined),
    saveEdit: vi.fn(async () => ({ ok: true, kind: "saved" })),
    check: vi.fn(async () => ({ ok: true, kind: "slop", findings: [] })),
    completeInline: vi.fn(async () => " 그는 숨을 골랐다."),
    ...overrides,
  }
  const novel = { listChapters: vi.fn(async () => [{ title: "1장", stems: ["001-a", "002-b"] }]) }
  const rpc = new DraftRpc({
    drafts: drafts as never,
    novel: novel as never,
    getProjectRoot: async (): Promise<NodeUri | undefined> => root,
  })
  return { handlers: rpc.handlers(), drafts: drafts as Record<string, ReturnType<typeof vi.fn>>, novel }
}

describe("draft rpc", () => {
  it("reads a draft's body, or says there is none", async () => {
    const draft = { body: "본문", generatedAt: "2026-12-18T00:00:00Z", model: "m", warnings: ["w"] }
    const present = draftRpc({ readDraft: vi.fn(async () => ({ uri: workspaceRoot, draft })) })

    expect(await present.handlers["drafts.read"]({ sceneStem: "001-a" })).toEqual({
      exists: true,
      body: "본문",
      generatedAt: "2026-12-18T00:00:00Z",
      model: "m",
      warnings: ["w"],
    })
    expect(await draftRpc().handlers["drafts.read"]({ sceneStem: "001-a" })).toEqual({
      exists: false,
      body: "",
      warnings: [],
    })
  })

  it("saves a hand edit and reports what happened", async () => {
    const { handlers, drafts } = draftRpc({ saveEdit: vi.fn(async () => ({ ok: true, kind: "unchanged" })) })

    expect(await handlers["drafts.save"]({ sceneStem: "001-a", body: "고친 글" })).toEqual({ status: "unchanged" })
    expect(drafts.saveEdit).toHaveBeenCalledWith({
      workspaceRoot,
      sceneStem: "001-a",
      body: "고친 글",
      shouldCreateMissing: true,
    })
  })

  it("turns each kind of check into findings with a severity", async () => {
    const grammar = draftRpc({
      check: vi.fn(async () => ({
        ok: true,
        kind: "grammar",
        issues: [{ start: 0, end: 2, original: "루", suggestion: "로", reason: "맞춤법" }],
      })),
    })
    const continuity = draftRpc({
      check: vi.fn(async () => ({
        ok: true,
        kind: "continuity",
        hasFacts: true,
        issues: [{ start: 3, end: 5, original: "x", reason: "앞과 다름", severity: "high" }],
      })),
    })

    expect(await grammar.handlers["drafts.check"]({ sceneStem: "001-a", kind: "grammar", text: "t" })).toEqual({
      findings: [{ start: 0, end: 2, kind: "grammar", message: "맞춤법", severity: "warning", suggestion: "로" }],
    })
    expect(
      await continuity.handlers["drafts.check"]({ sceneStem: "001-a", kind: "continuity", text: "t" })
    ).toEqual({ findings: [{ start: 3, end: 5, kind: "continuity", message: "앞과 다름", severity: "error" }] })
  })

  it("passes a failed check on as an error", async () => {
    const { handlers } = draftRpc({ check: vi.fn(async () => ({ ok: false, kind: "failed", message: "모델이 답하지 않았습니다" })) })

    await expect(handlers["drafts.check"]({ sceneStem: "001-a", kind: "slop", text: "t" })).rejects.toThrow(
      "모델이 답하지 않았습니다"
    )
  })

  it("completes the text before the cursor", async () => {
    const { handlers, drafts } = draftRpc()

    expect(await handlers["drafts.complete"]({ sceneStem: "001-a", prefix: "그는 창밖을 보며" })).toEqual({
      text: " 그는 숨을 골랐다.",
    })
    expect(drafts.completeInline).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceRoot, sceneStem: "001-a", prefix: "그는 창밖을 보며" })
    )
  })

  it("lists the chapters, or none when no work is open", async () => {
    expect(await draftRpc().handlers["scenes.chapters"]({})).toEqual({
      chapters: [{ title: "1장", stems: ["001-a", "002-b"] }],
    })
    expect(await draftRpc({}, { hasWork: false }).handlers["scenes.chapters"]({})).toEqual({ chapters: [] })
  })
})
