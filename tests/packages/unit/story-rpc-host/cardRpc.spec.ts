import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-host-node/src/nodeUri"
import { CardRpc } from "../../../../packages/story-rpc-host/src/cardRpcHandlers"

const workspaceRoot = NodeUri.file("/ws")

function cardRpc(cards: Record<string, unknown>, { hasWork = true }: { hasWork?: boolean } = {}): CardRpc {
  return new CardRpc({
    cards: cards as never,
    getProjectRoot: async (): Promise<NodeUri | undefined> => (hasWork ? workspaceRoot : undefined),
    parseUri: (text: string): NodeUri => NodeUri.parse(text),
  })
}

describe("card rpc", () => {
  it("shows a card as its facts and the sections that have lines", async () => {
    const view = {
      kind: "character",
      slug: "elia",
      name: "엘리아",
      facts: ["주인공", "17세"],
      sections: [{ id: "relations", label: "관계", lines: [{ label: "세라", text: "소꿉친구" }] }],
    }
    const readViewOf = vi.fn(async () => ({
      ...view,
      sections: [{ id: "personality", label: "성격", lines: [] }, ...view.sections],
    }))

    expect(await cardRpc({ readViewOf }).handlers()["cards.view"]({ slug: "elia" })).toEqual({ view })
    expect(readViewOf).toHaveBeenCalledWith(workspaceRoot, "elia")
    expect(await cardRpc({ readViewOf: vi.fn(async () => undefined) }).handlers()["cards.view"]({ slug: "x" })).toEqual({})
  })

  it("renames a card and says how many references followed", async () => {
    const rename = vi.fn(async () => ({ ok: true, kind: "renamed", fromId: "elia", toId: "elia-han", rewrittenCount: 3, unreadableFiles: [] }))

    expect(
      await cardRpc({ rename }).handlers()["cards.rename"]({ type: "character", fromSlug: "elia", toSlug: "elia-han" })
    ).toEqual({ slug: "elia-han", rewrittenCount: 3 })
    expect(rename).toHaveBeenCalledWith({ workspaceRoot, category: "character", fromId: "elia", toId: "elia-han" })
  })

  it("passes the engine's reason when a rename is refused", async () => {
    const rename = vi.fn(async () => ({ ok: false, kind: "exists", message: "이미 있는 이름입니다: sera" }))

    await expect(
      cardRpc({ rename }).handlers()["cards.rename"]({ type: "location", fromSlug: "school", toSlug: "sera" })
    ).rejects.toThrow("이미 있는 이름입니다: sera")
    expect(rename).toHaveBeenCalledWith(expect.objectContaining({ category: "background" }))
  })

  it("lists the people, their relations and the narrators", async () => {
    const graph = {
      people: [{ id: "u1", slug: "elia", name: "엘리아", role: "main" }, { id: "u2", slug: "sera", name: "세라" }],
      relations: [{ fromId: "u1", toId: "u2", text: "소꿉친구" }],
    }
    const handlers = cardRpc({
      listRelations: vi.fn(async () => graph),
      listNarrators: vi.fn(async () => new Map([["main", { type: "narrator", id: "main", name: "서린의 목소리" }]])),
    }).handlers()

    expect(await handlers["cards.relations"]({})).toEqual(graph)
    expect(await handlers["cards.narrators"]({})).toEqual({ narrators: [{ slug: "main", name: "서린의 목소리" }] })
  })

  it("answers empty lists when no work is open", async () => {
    const handlers = cardRpc({}, { hasWork: false }).handlers()

    expect(await handlers["cards.relations"]({})).toEqual({ people: [], relations: [] })
    expect(await handlers["cards.narrators"]({})).toEqual({ narrators: [] })
    expect(await handlers["cards.view"]({ slug: "elia" })).toEqual({})
  })
})
