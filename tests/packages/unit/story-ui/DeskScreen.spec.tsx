import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DeskScreen, type DeskScreenProps } from "../../../../packages/story-ui/src/components/desk/DeskScreen"
import { UnsavedDrafts } from "../../../../packages/story-ui/src/lib/unsavedDrafts"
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

function renderDesk(transport: AnsweringTransport, props: Partial<DeskScreenProps> = {}): void {
  renderWithTransport(
    <DeskScreen hasWork unsavedDrafts={new UnsavedDrafts(transport)} onOpenInStudio={vi.fn()} {...props} />,
    transport
  )
}

async function openedEditor(text: string): Promise<HTMLTextAreaElement> {
  await waitFor(() => expect((screen.getByLabelText("원고") as HTMLTextAreaElement).value).toBe(text))
  return screen.getByLabelText("원고") as HTMLTextAreaElement
}

describe("DeskScreen", () => {
  it("lists the scenes under their chapter and opens the first scene's draft", async () => {
    const transport = deskTransport()
    renderDesk(transport)

    expect(await screen.findByText("1장 · 돌아온 사람")).toBeTruthy()
    expect(screen.getByText("001 귀항")).toBeTruthy()
    expect(screen.getByText("초안 없음")).toBeTruthy()
    await openedEditor("하나는 녹슨 열쇠를 보았다.")
    expect(transport.countOf("drafts.check")).toBe(1)
  })

  it("offers to write by hand when a scene has no draft yet", async () => {
    renderDesk(deskTransport())

    fireEvent.click(await screen.findByText("002 등대의 열쇠"))

    expect(await screen.findByText("아직 초안이 없습니다")).toBeTruthy()
    expect(screen.getByText("초안 생성")).toBeTruthy()
  })

  it("saves the first text a writer types by hand", async () => {
    const transport = deskTransport()
    renderDesk(transport)
    fireEvent.click(await screen.findByText("002 등대의 열쇠"))

    fireEvent.click(await screen.findByText("직접 쓰기"))
    fireEvent.change(await openedEditor(""), { target: { value: "손으로 쓴 첫 글" } })

    await waitFor(() => expect(transport.countOf("drafts.save")).toBe(1), { timeout: 3000 })
    expect(transport.requests.find((request) => request.method === "drafts.save")?.payload).toEqual({
      sceneStem: "002-key",
      body: "손으로 쓴 첫 글",
    })
    expect(await screen.findByText("저장했습니다")).toBeTruthy()
  })

  it("saves a hand edit a moment after typing stops", async () => {
    const transport = deskTransport()
    renderDesk(transport)
    const editor = await openedEditor("하나는 녹슨 열쇠를 보았다.")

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
    renderDesk(transport)
    await screen.findByText("001 귀항")
    expect(transport.countOf("scenes.list")).toBe(1)

    act(() => transport.publish("scenes.listChanged", {}))

    await waitFor(() => expect(transport.countOf("scenes.list")).toBe(2))
  })

  it("asks for a work when none is open", async () => {
    renderDesk(deskTransport(), { hasWork: false })

    expect(await screen.findByText("열린 작품이 없습니다")).toBeTruthy()
    expect(screen.queryByText("장편 실행 서랍")).toBeNull()
  })

  it("opens the novel run drawer even before the work has scenes", async () => {
    const transport = deskTransport({
      "scenes.list": () => ({ scenes: [] }),
      "scenes.chapters": () => ({ chapters: [] }),
      "novel.status": () => ({ stages: [{ name: "outline", label: "아웃라인" }], budgetUsd: 0, isRunning: false }),
    })
    renderDesk(transport)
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
    renderDesk(transport)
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

describe("DeskScreen when reading fails", () => {
  it("says why the work could not be read and reads it again on request", async () => {
    let isBroken = true
    const transport = deskTransport({
      "scenes.list": () => {
        if (isBroken) {
          throw new Error("structure.yaml 을 읽지 못했습니다")
        }
        return { scenes }
      },
    })
    renderDesk(transport)

    expect((await screen.findByRole("alert")).textContent).toContain("structure.yaml 을 읽지 못했습니다")
    expect(screen.queryByText("불러오는 중…")).toBeNull()

    isBroken = false
    fireEvent.click(screen.getByText("다시 하기"))

    expect(await screen.findByText("001 귀항")).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("never calls a draft missing when it could not be read", async () => {
    let isBroken = true
    const transport = deskTransport({
      "drafts.read": () => {
        if (isBroken) {
          throw new Error("초안 머리글이 깨졌습니다")
        }
        return { exists: true, body: "하나는 녹슨 열쇠를 보았다.", warnings: [] }
      },
    })
    renderDesk(transport)

    expect((await screen.findByRole("alert")).textContent).toContain("초안 머리글이 깨졌습니다")
    expect(screen.queryByText("아직 초안이 없습니다")).toBeNull()
    expect((screen.getByText("초안 생성") as HTMLButtonElement).disabled).toBe(true)

    isBroken = false
    fireEvent.click(screen.getByText("다시 하기"))

    await openedEditor("하나는 녹슨 열쇠를 보았다.")
    expect(screen.queryByRole("alert")).toBeNull()
  })
})

describe("DeskScreen keeping unsaved text", () => {
  it("saves at once when the writer moves to another scene before the pause is over", async () => {
    let fileBody = "하나는 녹슨 열쇠를 보았다."
    const transport = deskTransport({
      "drafts.read": (payload) =>
        payload.sceneStem === "001-return"
          ? { exists: true, body: fileBody, warnings: [] }
          : { exists: false, body: "", warnings: [] },
      "drafts.save": (payload) => {
        fileBody = String(payload.body)
        return { status: "saved" }
      },
    })
    renderDesk(transport)
    fireEvent.change(await openedEditor(fileBody), { target: { value: "고친 글" } })

    fireEvent.click(screen.getByText("002 등대의 열쇠"))

    await waitFor(() => expect(transport.countOf("drafts.save")).toBe(1), { timeout: 500 })
    expect(transport.requests.find((request) => request.method === "drafts.save")?.payload).toEqual({
      sceneStem: "001-return",
      body: "고친 글",
    })
    expect(await screen.findByText("아직 초안이 없습니다")).toBeTruthy()
    fireEvent.click(screen.getByText("001 귀항"))
    await openedEditor("고친 글")
  })

  it("shows the unsaved text again after a failed save and a visit to another scene", async () => {
    const transport = deskTransport({
      "drafts.save": () => {
        throw new Error("디스크가 가득 찼습니다")
      },
    })
    renderDesk(transport)
    fireEvent.change(await openedEditor("하나는 녹슨 열쇠를 보았다."), { target: { value: "고친 글" } })

    fireEvent.click(screen.getByText("002 등대의 열쇠"))
    expect(await screen.findByText("아직 초안이 없습니다")).toBeTruthy()
    fireEvent.click(screen.getByText("001 귀항"))

    await openedEditor("고친 글")
    expect(screen.getByText("저장하지 못했습니다")).toBeTruthy()
  })

  it("opens the studio only after the edit is saved", async () => {
    const onOpenInStudio = vi.fn()
    let finishSave: () => void = () => undefined
    const transport = deskTransport({
      "drafts.save": () => new Promise((resolve) => (finishSave = (): void => resolve({ status: "saved" }))),
    })
    renderDesk(transport, { onOpenInStudio })
    fireEvent.change(await openedEditor("하나는 녹슨 열쇠를 보았다."), { target: { value: "고친 글" } })

    fireEvent.click(screen.getByText("스튜디오에서 고치기"))
    await waitFor(() => expect(transport.countOf("drafts.save")).toBe(1), { timeout: 500 })
    expect(onOpenInStudio).not.toHaveBeenCalled()
    finishSave()

    await waitFor(() => expect(onOpenInStudio).toHaveBeenCalledWith(scenes[0]))
  })

  it("stays on the manuscript when the edit could not be saved before a new generation", async () => {
    const transport = deskTransport({
      "drafts.save": () => {
        throw new Error("디스크가 가득 찼습니다")
      },
    })
    renderDesk(transport)
    fireEvent.change(await openedEditor("하나는 녹슨 열쇠를 보았다."), { target: { value: "고친 글" } })

    fireEvent.click(screen.getByText("다시 생성"))

    expect(await screen.findByText("저장하지 못했습니다")).toBeTruthy()
    expect(transport.countOf("scenes.generateDraft")).toBe(0)
    expect((screen.getByLabelText("원고") as HTMLTextAreaElement).value).toBe("고친 글")
  })
})
