import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { QuestionBand } from "@webview/components/sidebar/QuestionBand"
import { QuestionPanel } from "@webview/components/sidebar/QuestionPanel"
import type { StudioQuestionView } from "@storyboard/story-contracts"

const item: StudioQuestionView = {
  kind: "confirmation",
  id: "c2",
  title: "초고가 새로 정한 것",
  text: "확정 사실: 하나는 항구에서 자랐다",
  notes: ["근거: 초고가 새로 정함 · 비트 2"],
  choices: [
    { number: 1, label: "받는다" },
    { number: 2, label: "숨은 일로 연대기에 적는다" },
    { number: 3, label: "버린다" }
  ],
  writeHint: "고쳐서 받으려면 직접 써 주세요."
}

const motifs: StudioQuestionView = {
  kind: "confirmation",
  id: "motifs",
  title: "초고가 새로 쓴 소품·상징",
  text: "이어지는 씬에서도 쓸 것을 고르세요.",
  notes: [],
  choices: [],
  picks: { mode: "keep", items: ["살아 있는 모티프: 낡은 등불", "살아 있는 모티프: 젖은 장화"] }
}

const start: StudioQuestionView = {
  kind: "scene",
  id: "start",
  title: "씬이 시작하는 때",
  text: "이 씬은 언제 시작하나요?",
  notes: [],
  choices: [
    { number: 1, label: "아침" },
    { number: 2, label: "밤" }
  ],
  writeHint: "때를 고르거나 시각을 적어 주세요."
}

type Message = { id: string; method: string; payload: Record<string, unknown>; answered?: boolean }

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

function renderPanel(postMessage: ReturnType<typeof vi.fn>): void {
  render(<QuestionPanel scope={{ kind: "scene", stem: "001-harbor" }} vscodeApi={{ postMessage } as never} />)
}

describe("QuestionPanel", () => {
  afterEach(() => {
    cleanup()
  })

  it("asks one question at a time and moves on with what was written", async () => {
    const postMessage = vi.fn()
    renderPanel(postMessage)
    const listed: Message = await respond(postMessage, "questions.list", { ok: true, questions: [item, start], notes: [] })
    expect(listed.payload).toEqual({ scope: { kind: "scene", stem: "001-harbor" } })

    expect(await screen.findByText("확정 사실: 하나는 항구에서 자랐다")).toBeTruthy()
    expect(screen.getByText(/남은 질문 2개 · 초고가 새로 정한 것/)).toBeTruthy()
    fireEvent.click(screen.getByText("받는다"))
    const answered: Message = await respond(postMessage, "questions.answer", {
      ok: true,
      lines: ["받았습니다: 하나는 항구에서 자랐다"],
      questions: [start],
      notes: []
    })

    expect(answered.payload).toEqual({
      scope: { kind: "scene", stem: "001-harbor" },
      kind: "confirmation",
      id: "c2",
      answer: { kind: "choice", number: 1 }
    })
    expect(await screen.findByText("이 씬은 언제 시작하나요?")).toBeTruthy()
    expect(screen.getByText(/받았습니다: 하나는 항구에서 자랐다/)).toBeTruthy()
  })

  it("sends a written answer and the numbers picked, in order", async () => {
    const postMessage = vi.fn()
    renderPanel(postMessage)
    await respond(postMessage, "questions.list", { ok: true, questions: [item, motifs], notes: [] })

    fireEvent.click(await screen.findByRole("button", { name: "직접 쓰기" }))
    fireEvent.change(screen.getByPlaceholderText("고쳐서 받으려면 직접 써 주세요."), { target: { value: "하나는 등대에서 자랐다" } })
    fireEvent.click(screen.getByRole("button", { name: "이렇게 적기" }))
    const written: Message = await respond(postMessage, "questions.answer", { ok: true, lines: [], questions: [motifs], notes: [] })
    expect(written.payload.answer).toEqual({ kind: "written", text: "하나는 등대에서 자랐다" })

    expect(await screen.findByRole("button", { name: "하나도 쓰지 않기" })).toBeTruthy()
    fireEvent.click(screen.getByText("살아 있는 모티프: 젖은 장화"))
    fireEvent.click(screen.getByText("살아 있는 모티프: 낡은 등불"))
    fireEvent.click(screen.getByRole("button", { name: "고른 2개 쓰기" }))
    const picked: Message = await respond(postMessage, "questions.answer", { ok: true, lines: [], questions: [], notes: [] })
    expect(picked.payload.answer).toEqual({ kind: "picks", numbers: [1, 2] })
    expect(await screen.findByText("답할 질문이 없습니다.")).toBeTruthy()
  })

  it("skips without writing anything, says what is left, and starts over", async () => {
    const postMessage = vi.fn()
    renderPanel(postMessage)
    await respond(postMessage, "questions.list", { ok: true, questions: [item, start], notes: [] })

    fireEvent.click(await screen.findByRole("button", { name: "건너뛰기" }))
    expect(await screen.findByText("이 씬은 언제 시작하나요?")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "건너뛰기" }))

    expect(await screen.findByText(/건너뛴 질문 2개가 남아 있습니다/)).toBeTruthy()
    expect(postMessage.mock.calls.map((call) => (call[0] as Message).method)).not.toContain("questions.answer")
    fireEvent.click(screen.getByRole("button", { name: "처음부터 다시" }))
    expect(await screen.findByText("확정 사실: 하나는 항구에서 자랐다")).toBeTruthy()
  })

  it("keeps the question and shows why when an answer is refused", async () => {
    const postMessage = vi.fn()
    renderPanel(postMessage)
    await respond(postMessage, "questions.list", { ok: true, questions: [item], notes: ["확인이 남았지만 질문이 이 기기에 없습니다."] })

    expect(await screen.findByText("확인이 남았지만 질문이 이 기기에 없습니다.")).toBeTruthy()
    fireEvent.click(screen.getByText("버린다"))
    await respond(postMessage, "questions.answer", { ok: false, message: "이 씬에 남은 질문이 아닙니다.", lines: [], questions: [], notes: [] })

    expect(await screen.findByText("이 씬에 남은 질문이 아닙니다.")).toBeTruthy()
    expect(screen.getByText("확정 사실: 하나는 항구에서 자랐다")).toBeTruthy()
  })
})

describe("QuestionBand", () => {
  afterEach(() => {
    cleanup()
  })

  it("counts what is open by kind and opens the questions", async () => {
    const postMessage = vi.fn()
    const onOpen = vi.fn()
    render(<QuestionBand scope={{ kind: "scene", stem: "001-harbor" }} refreshKey="chat:0" vscodeApi={{ postMessage } as never} onOpen={onOpen} />)
    await respond(postMessage, "questions.list", { ok: true, questions: [item, motifs, start], notes: [] })

    expect(await screen.findByText(/답할 질문 3개 · 초고가 정한 것 2개 · 씬의 때 1개/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "질문 열기" }))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it("shows nothing when there is nothing to answer", async () => {
    const postMessage = vi.fn()
    const { container } = render(
      <QuestionBand scope={{ kind: "project" }} refreshKey="chat:0" vscodeApi={{ postMessage } as never} onOpen={vi.fn()} />
    )
    await respond(postMessage, "questions.list", { ok: true, questions: [], notes: [] })

    expect(container.textContent).toBe("")
  })
})
