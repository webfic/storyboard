import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DeskScreen } from "../../../../packages/story-ui/src/components/desk/DeskScreen"
import { AnsweringTransport, renderWithTransport } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
})

const scenes = [
  { stem: "001-return", order: 1, slug: "return", title: "귀항", sceneUri: "file:///w/scene/001-return.card", status: "ready", sceneMtime: 1 },
  { stem: "002-key", order: 2, slug: "key", title: "등대의 열쇠", sceneUri: "file:///w/scene/002-key.card", status: "missing", sceneMtime: 2 },
]

function deskTransport(overrides: Record<string, (payload: Record<string, unknown>) => unknown> = {}): AnsweringTransport {
  return new AnsweringTransport({
    "scenes.list": () => ({ scenes }),
    "scenes.chapters": () => ({ chapters: [{ title: "1장 · 돌아온 사람", stems: ["001-return", "002-key"] }] }),
    "cards.list": () => ({ cards: [{ type: "character", id: "hana", name: "하나", uri: "file:///w/character/hana.card", description: "등대지기의 딸" }] }),
    "usage.read": () => ({}),
    "drafts.read": (payload) =>
      payload.sceneStem === "001-return"
        ? { exists: true, body: "하나는 녹슨 열쇠를 보았다.", warnings: [] }
        : { exists: false, body: "", warnings: [] },
    "drafts.check": () => ({ findings: [] }),
    "drafts.save": () => ({ status: "saved" }),
    ...overrides,
  })
}

describe("DeskScreen", () => {
  it("lists the scenes under their chapter and opens the first scene's draft", async () => {
    const transport = deskTransport()
    renderWithTransport(<DeskScreen hasWork onOpenInStudio={vi.fn()} />, transport)

    expect(await screen.findByText("1장 · 돌아온 사람")).toBeTruthy()
    expect(screen.getByText("001 귀항")).toBeTruthy()
    expect(screen.getByText("초안 없음")).toBeTruthy()
    await waitFor(() =>
      expect((screen.getByLabelText("원고") as HTMLTextAreaElement).value).toBe("하나는 녹슨 열쇠를 보았다.")
    )
    expect(transport.countOf("drafts.check")).toBe(1)
  })

  it("offers to write by hand when a scene has no draft yet", async () => {
    renderWithTransport(<DeskScreen hasWork onOpenInStudio={vi.fn()} />, deskTransport())

    fireEvent.click(await screen.findByText("002 등대의 열쇠"))

    expect(await screen.findByText("아직 초안이 없습니다")).toBeTruthy()
    expect(screen.getByText("초안 생성")).toBeTruthy()
  })

  it("saves a hand edit a moment after typing stops", async () => {
    const transport = deskTransport()
    renderWithTransport(<DeskScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    const editor = (await screen.findByLabelText("원고")) as HTMLTextAreaElement
    await waitFor(() => expect(editor.value).not.toBe(""))

    fireEvent.change(editor, { target: { value: "하나는 녹슨 열쇠를 주머니에 넣었다." } })

    await waitFor(() => expect(transport.countOf("drafts.save")).toBe(1), { timeout: 3000 })
    expect(transport.requests.find((request) => request.method === "drafts.save")?.payload).toEqual({
      sceneStem: "001-return",
      body: "하나는 녹슨 열쇠를 주머니에 넣었다.",
    })
    expect(await screen.findByText("저장했습니다")).toBeTruthy()
  })

  it("reads the scene list again when the work's scenes change", async () => {
    const transport = deskTransport()
    renderWithTransport(<DeskScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    await screen.findByText("001 귀항")
    expect(transport.countOf("scenes.list")).toBe(1)

    act(() => transport.publish("scenes.listChanged", {}))

    await waitFor(() => expect(transport.countOf("scenes.list")).toBe(2))
  })

  it("asks for a work when none is open", async () => {
    renderWithTransport(<DeskScreen hasWork={false} onOpenInStudio={vi.fn()} />, deskTransport())

    expect(await screen.findByText("열린 작품이 없습니다")).toBeTruthy()
    expect(screen.queryByText("장편 실행 서랍")).toBeNull()
  })

  it("opens the novel run drawer even before the work has scenes", async () => {
    const transport = deskTransport({
      "scenes.list": () => ({ scenes: [] }),
      "scenes.chapters": () => ({ chapters: [] }),
      "novel.status": () => ({ stages: [{ name: "outline", label: "아웃라인" }], budgetUsd: 0, isRunning: false }),
    })
    renderWithTransport(<DeskScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    expect(await screen.findByText("아직 씬이 없습니다")).toBeTruthy()

    fireEvent.click(screen.getByText("장편 실행 서랍"))

    expect(await screen.findByText("아웃라인")).toBeTruthy()
    expect(screen.getByText("아직 씬이 없습니다. 실행하면 장 계획과 씬부터 만듭니다.")).toBeTruthy()
    fireEvent.click(screen.getByLabelText("서랍 닫기"))
    expect(screen.getByText("장편 실행 서랍")).toBeTruthy()
  })

  it("keeps a running novel in the drawer when the run makes the work's first scenes", async () => {
    let listed: typeof scenes | [] = []
    const transport = deskTransport({
      "scenes.list": () => ({ scenes: listed }),
      "scenes.chapters": () => ({ chapters: [] }),
      "novel.status": () => ({ stages: [{ name: "outline", label: "아웃라인" }], budgetUsd: 0, isRunning: false }),
      "novel.run": () => new Promise(() => undefined),
    })
    renderWithTransport(<DeskScreen hasWork onOpenInStudio={vi.fn()} />, transport)
    fireEvent.click(await screen.findByText("장편 실행 서랍"))
    fireEvent.click(await screen.findByText("실행"))
    act(() => transport.publish("novel.progress", { stage: "outline", message: "아웃라인 생성 중…" }))
    expect(await screen.findByText("일시정지")).toBeTruthy()

    listed = scenes
    act(() => transport.publish("scenes.listChanged", {}))

    expect(await screen.findByText("001 귀항")).toBeTruthy()
    expect(screen.getByText("일시정지")).toBeTruthy()
    expect(screen.getByText("아웃라인 · 아웃라인 생성 중…")).toBeTruthy()
    expect(transport.countOf("novel.status")).toBe(1)
  })
})
