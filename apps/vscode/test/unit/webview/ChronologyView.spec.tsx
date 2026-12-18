import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ChronologyView } from "@webview/components/chronology/ChronologyView"
import type { ChronologyBoard } from "@storyboard/story-contracts"

type Message = { id: string; method: string; payload: Record<string, unknown>; answered?: boolean }

const board: ChronologyBoard = {
  exists: true,
  dayOne: "봄 축제 첫날",
  days: [
    {
      label: "1일째",
      items: [
        {
          kind: "scene",
          id: "001-harbor",
          title: "항구",
          time: "",
          who: ["hana"],
          isFlashback: false,
          isAgent: false,
          path: "scene/001-harbor.card/card.yaml"
        }
      ]
    },
    {
      label: "2일째",
      items: [
        {
          kind: "event",
          id: "post-office",
          title: "준이 우체국에서 소포를 찾는다",
          time: "아침",
          who: ["jun"],
          place: { name: "항구", path: "background/harbor.card/card.yaml" },
          isFlashback: false,
          isAgent: true
        },
        {
          kind: "event",
          id: "storm",
          title: "폭풍이 온다",
          time: "밤",
          who: [],
          isFlashback: false,
          isAgent: false
        }
      ]
    }
  ],
  people: [
    { id: "hana", name: "하나", path: "character/hana.card/card.yaml" },
    { id: "jun", name: "준", path: "character/jun.card/card.yaml" }
  ],
  unplaced: [{ stem: "004-ending", title: "끝", path: "scene/004-ending.card/card.yaml" }],
  findings: [{ isConflict: true, message: "씬 003-letter이(가) 앞 씬 002-station보다 이른 때입니다." }],
  chronologyPath: ".storyboard/chronology.yaml"
}

function renderView(): ReturnType<typeof vi.fn> {
  const postMessage = vi.fn()
  vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage }))
  render(<ChronologyView initialData={{ title: "연대기", isStoryboardProject: true }} />)
  return postMessage
}

async function respond(postMessage: ReturnType<typeof vi.fn>, method: string, payload: unknown): Promise<Message> {
  const request: Message = await waitFor(() => {
    const pending: Message | undefined = postMessage.mock.calls
      .map((call) => call[0] as Message)
      .find((message) => message.method === method && !message.answered)
    if (pending === undefined) {
      throw new Error(`no pending ${method} request`)
    }
    return pending
  })
  request.answered = true
  await act(async () => {
    window.dispatchEvent(new MessageEvent("message", { data: { type: "response", id: request.id, ok: true, payload } }))
    await Promise.resolve()
  })
  return request
}

function opened(postMessage: ReturnType<typeof vi.fn>): unknown[] {
  return postMessage.mock.calls
    .map((call) => call[0] as Message)
    .filter((message) => message.method === "chronology.open")
    .map((message) => message.payload)
}

describe("ChronologyView", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("lays the days out by person, with the frame, the findings and the scenes left unplaced", async () => {
    const postMessage = renderView()
    await respond(postMessage, "questions.list", { ok: true, questions: [], notes: [] })
    await respond(postMessage, "chronology.board", { ok: true, board })

    expect(await screen.findByText("1일째: 봄 축제 첫날")).toBeTruthy()
    expect(screen.getByText(/앞 씬 002-station보다 이른 때입니다/)).toBeTruthy()
    const table = screen.getByRole("table")
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["날", "하나", "준", "인물 없음"])
    expect(within(table).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["1일째", "2일째"])
    expect(within(table).getByText("아침")).toBeTruthy()
    expect(within(table).getByText("에이전트")).toBeTruthy()
    expect(screen.getByText("날에 놓이지 않은 씬 1개")).toBeTruthy()
  })

  it("opens scenes, people, places, events and unplaced scenes", async () => {
    const postMessage = renderView()
    await respond(postMessage, "chronology.board", { ok: true, board })

    fireEvent.click(await screen.findByRole("button", { name: "씬 001-harbor 열기" }))
    fireEvent.click(screen.getByRole("button", { name: "준 카드 열기" }))
    fireEvent.click(screen.getByRole("button", { name: "항구 카드 열기" }))
    fireEvent.click(screen.getByRole("button", { name: "사건 post-office 열기" }))
    fireEvent.click(screen.getByRole("button", { name: "씬 004-ending 열기" }))

    expect(opened(postMessage)).toEqual([
      { path: "scene/001-harbor.card/card.yaml" },
      { path: "character/jun.card/card.yaml" },
      { path: "background/harbor.card/card.yaml" },
      { path: ".storyboard/chronology.yaml" },
      { path: "scene/004-ending.card/card.yaml" }
    ])
  })

  it("keeps only one person's days when that person is chosen", async () => {
    const postMessage = renderView()
    await respond(postMessage, "chronology.board", { ok: true, board })

    const people = await screen.findByRole("group", { name: "인물" })
    fireEvent.click(within(people).getByRole("button", { name: "준" }))

    const table = screen.getByRole("table")
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["날", "준"])
    expect(within(table).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["2일째"])
    expect(within(people).getByRole("button", { name: "준" }).getAttribute("aria-pressed")).toBe("true")
  })

  it("says the work has no chronology and still lists the scenes to place", async () => {
    const postMessage = renderView()
    await respond(postMessage, "chronology.board", {
      ok: true,
      board: { ...board, exists: false, dayOne: undefined, days: [], people: [], findings: [] }
    })

    expect(await screen.findByText("이 작품에는 연대기가 없습니다.")).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
    expect(screen.getByRole("button", { name: "씬 004-ending 열기" })).toBeTruthy()
  })

  it("shows why the chronology could not be read and reads it again when it changes", async () => {
    const postMessage = renderView()
    await respond(postMessage, "chronology.board", { ok: false, message: "연대기 파일을 읽지 못했습니다" })
    expect(await screen.findByText("연대기 파일을 읽지 못했습니다")).toBeTruthy()

    await act(async () => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: "event", method: "chronology.changed", payload: {} } }))
      await Promise.resolve()
    })
    await respond(postMessage, "chronology.board", { ok: true, board })

    expect(await screen.findByRole("table")).toBeTruthy()
    expect(screen.queryByText("연대기 파일을 읽지 못했습니다")).toBeNull()
  })

  it("answers the chronology proposals in place and goes back to the table", async () => {
    const proposal = {
      kind: "chronology",
      id: "day-one",
      title: "연대기 제안",
      text: "1일째: 봄 축제 첫날",
      notes: [],
      choices: [
        { number: 1, label: "받는다" },
        { number: 2, label: "버린다" }
      ]
    }
    const postMessage = renderView()
    await respond(postMessage, "questions.list", { ok: true, questions: [proposal], notes: [] })
    await respond(postMessage, "chronology.board", { ok: true, board })

    fireEvent.click(await screen.findByRole("button", { name: "질문 열기" }))
    await respond(postMessage, "questions.list", { ok: true, questions: [proposal], notes: [] })
    expect(await screen.findByText("1일째: 봄 축제 첫날", { selector: "p" })).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "대화로" }))
    await respond(postMessage, "chronology.board", { ok: true, board })
    expect(await screen.findByRole("table")).toBeTruthy()
  })
})
