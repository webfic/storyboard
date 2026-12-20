import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CodexScreen } from "../../../../packages/story-ui/src/components/codex/CodexScreen"
import { AnsweringTransport, renderWithTransport, type RpcAnswer } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
})

const characters = [
  { type: "character", id: "seorin", name: "서린", uri: "file:///w/character/seorin.card", role: "main", description: "헌책방 점장" },
  { type: "character", id: "doyun", name: "도윤", uri: "file:///w/character/doyun.card", role: "supporting" },
]

const views: Record<string, unknown> = {
  seorin: {
    kind: "character",
    slug: "seorin",
    name: "서린",
    facts: ["주연", "29세"],
    sections: [{ id: "relations", label: "관계", lines: [{ label: "도윤", text: "매일 오는 손님" }] }],
  },
  doyun: { kind: "character", slug: "doyun", name: "도윤", facts: [], sections: [] },
  narrator: { kind: "narrator", slug: "narrator", name: "서점의 목소리", facts: ["1인칭"], sections: [] },
}

const usage = {
  scenes: {},
  characters: { seorin: { costUsd: 0.02, tokens: 0, hasUnpricedUsage: false } },
  backgrounds: {},
  total: { costUsd: 0.02, tokens: 0, hasUnpricedUsage: false },
}

function codexTransport(overrides: Record<string, RpcAnswer> = {}): AnsweringTransport {
  return new AnsweringTransport({
    "cards.list": (payload) => ({ cards: payload.type === "character" ? characters : [] }),
    "cards.narrators": () => ({ narrators: [{ slug: "narrator", name: "서점의 목소리" }] }),
    "cards.relations": () => ({
      people: [
        { id: "u1", slug: "seorin", name: "서린", role: "main" },
        { id: "u2", slug: "doyun", name: "도윤" },
      ],
      relations: [{ fromId: "u1", toId: "u2", text: "매일 오는 손님" }],
    }),
    "cards.view": (payload) => ({ view: views[String(payload.slug)] }),
    "cards.pending.list": (payload) => ({ ok: true, changes: payload.slug === "seorin" ? [{ origin: "interview", summary: "1줄", sections: [] }] : [] }),
    "usage.read": () => usage,
    ...overrides,
  })
}

describe("CodexScreen", () => {
  it("lists the people by role and opens the first card", async () => {
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, codexTransport())

    expect(await screen.findByRole("heading", { name: "서린" })).toBeTruthy()
    expect(screen.getByText("주연")).toBeTruthy()
    expect(screen.getByText("조연")).toBeTruthy()
    expect(screen.getByText("주연 · 29세")).toBeTruthy()
    expect(screen.getByText("매일 오는 손님")).toBeTruthy()
    expect(screen.getByText(/기다리는 제안 1건/)).toBeTruthy()
    expect(document.querySelector('[aria-label="AI 사용량 $0.02"]')).toBeTruthy()
  })

  it("opens the studio on the chosen card", async () => {
    const onOpenInStudio = vi.fn()
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={onOpenInStudio} />, codexTransport())
    fireEvent.click(await screen.findByText("도윤"))
    await screen.findByRole("heading", { name: "도윤" })

    fireEvent.click(screen.getByText("스튜디오에서 고치기"))

    expect(onOpenInStudio).toHaveBeenCalledWith(characters[1])
  })

  it("renames a card and follows it to its new name", async () => {
    const transport = codexTransport({
      "cards.rename": () => ({ slug: "seorin-han", rewrittenCount: 2 }),
    })
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    await screen.findByRole("heading", { name: "서린" })

    fireEvent.click(screen.getByText("이름 바꾸기"))
    fireEvent.change(screen.getByLabelText(/새 이름/), { target: { value: "seorin-han" } })
    fireEvent.click(screen.getByText("바꾸기"))

    await waitFor(() => expect(transport.countOf("cards.rename")).toBe(1))
    expect(transport.requests.find((request) => request.method === "cards.rename")?.payload).toEqual({
      type: "character",
      fromSlug: "seorin",
      toSlug: "seorin-han",
    })
    await waitFor(() => expect(transport.countOf("cards.list")).toBeGreaterThan(2))
  })

  it("asks before removing a card and shows why the engine refused", async () => {
    const transport = codexTransport({
      "cards.delete": () => {
        throw new Error("씬 001 이 이 카드를 씁니다.")
      },
    })
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    await screen.findByRole("heading", { name: "서린" })

    fireEvent.click(screen.getByText("지우기"))
    expect(screen.getByRole("alertdialog")).toBeTruthy()
    expect(transport.countOf("cards.delete")).toBe(0)
    fireEvent.click(screen.getAllByText("지우기")[1])

    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByRole("alert").textContent).toContain("씬 001 이 이 카드를 씁니다.")
  })

  it("draws the relation graph and opens a person from it", async () => {
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, codexTransport())
    await screen.findByRole("heading", { name: "서린" })

    fireEvent.click(screen.getByRole("tab", { name: "관계도" }))

    expect(screen.getByRole("img", { name: "인물 관계도" })).toBeTruthy()
    expect(screen.getByText(/관계 1개/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText("도윤 카드 열기"))
    expect(await screen.findByRole("heading", { name: "도윤" })).toBeTruthy()
  })

  it("shows the narrators without card actions", async () => {
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, codexTransport())
    await screen.findByRole("heading", { name: "서린" })

    fireEvent.click(screen.getByRole("tab", { name: "서술자" }))

    expect(await screen.findByRole("heading", { name: "서점의 목소리" })).toBeTruthy()
    expect(screen.queryByText("이름 바꾸기")).toBeNull()
  })

  it("reads the cards again when they change and follows the cost", async () => {
    const transport = codexTransport()
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    await screen.findByRole("heading", { name: "서린" })
    const listedBefore: number = transport.countOf("cards.list")

    act(() => transport.publish("cards.listChanged", {}))
    await waitFor(() => expect(transport.countOf("cards.list")).toBeGreaterThan(listedBefore))
    await screen.findByRole("heading", { name: "서린" })

    act(() =>
      transport.publish("usage.changed", { ...usage, characters: { seorin: { costUsd: 0.05, tokens: 0, hasUnpricedUsage: false } } })
    )
    await waitFor(() => expect(document.querySelector('[aria-label="AI 사용량 $0.05"]')).toBeTruthy())
  })

  it("says why the codex could not be read and reads it again on request", async () => {
    let isBroken = true
    const transport = codexTransport({
      "cards.relations": () => {
        if (isBroken) {
          throw new Error("관계를 읽지 못했습니다")
        }
        return { people: [], relations: [] }
      },
    })
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, transport)

    expect((await screen.findByRole("alert")).textContent).toContain("관계를 읽지 못했습니다")
    expect(screen.queryByText("불러오는 중…")).toBeNull()

    isBroken = false
    fireEvent.click(screen.getByText("다시 하기"))

    expect(await screen.findByRole("heading", { name: "서린" })).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("says why one card could not be read and reads it again on request", async () => {
    let isBroken = true
    const transport = codexTransport({
      "cards.view": (payload) => {
        if (isBroken) {
          throw new Error("statements.yaml 이 깨졌습니다")
        }
        return { view: views[String(payload.slug)] }
      },
    })
    renderWithTransport(<CodexScreen hasWork onOpenInStudio={vi.fn()} />, transport)

    expect((await screen.findByRole("alert")).textContent).toContain("statements.yaml 이 깨졌습니다")
    expect(screen.queryByText("불러오는 중…")).toBeNull()

    isBroken = false
    fireEvent.click(screen.getByText("다시 하기"))

    expect(await screen.findByRole("heading", { name: "서린" })).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("asks for a work when none is open", () => {
    renderWithTransport(<CodexScreen hasWork={false} onOpenInStudio={vi.fn()} />, codexTransport())

    expect(screen.getByText("열린 작품이 없습니다")).toBeTruthy()
  })
})
