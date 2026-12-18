import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { RunDrawer } from "../../../../packages/story-ui/src/components/desk/RunDrawer"
import { AnsweringTransport, renderWithTransport, type RpcAnswer } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
})

const stages = [
  { name: "outline", label: "아웃라인" },
  { name: "characters", label: "인물" },
  { name: "seeds", label: "씬 시드" },
  { name: "chapters", label: "초안" },
]

const scenes = [
  { stem: "001-return", order: 1, slug: "return", title: "귀항", sceneUri: "file:///w/scene/001-return.card", status: "ready", sceneMtime: 1 },
  { stem: "002-key", order: 2, slug: "key", title: "등대의 열쇠", sceneUri: "file:///w/scene/002-key.card", status: "missing", sceneMtime: 2 },
] as const

const finished = { outcome: "completed", message: "원고를 조립했습니다.", costUsd: 2.5, budgetUsd: 20, isOverBudget: false }

function drawerTransport(overrides: Record<string, RpcAnswer> = {}): AnsweringTransport {
  return new AnsweringTransport({
    "novel.status": () => ({ stages, budgetUsd: 20, isRunning: false }),
    "novel.run": () => finished,
    ...overrides,
  })
}

function renderDrawer(transport: AnsweringTransport, onSelectScene: ReturnType<typeof vi.fn> = vi.fn()): void {
  renderWithTransport(
    <RunDrawer scenes={scenes} selectedStem="001-return" onSelectScene={onSelectScene} onClose={vi.fn()} />,
    transport
  )
}

function runThatWaits(): { answer: RpcAnswer; finish: () => void } {
  let finish: () => void = () => undefined
  const answer: RpcAnswer = () =>
    new Promise((resolve) => {
      finish = (): void => resolve(finished)
    })
  return { answer, finish: () => finish() }
}

describe("RunDrawer", () => {
  it("shows the stages in force, the scenes and the budget before a run", async () => {
    const onSelectScene = vi.fn()
    renderDrawer(drawerTransport(), onSelectScene)

    expect(await screen.findByText("아웃라인")).toBeTruthy()
    expect(screen.getByText("$0.00")).toBeTruthy()
    expect(screen.getByText("/ 상한 $20.00")).toBeTruthy()
    fireEvent.click(screen.getByLabelText("002 등대의 열쇠 · 초안 없음"))
    expect(onSelectScene).toHaveBeenCalledWith("002-key")
  })

  it("runs in the chosen mode and follows progress and spending", async () => {
    const run = runThatWaits()
    const transport = drawerTransport({ "novel.run": run.answer })
    renderDrawer(transport)
    await screen.findByText("아웃라인")

    fireEvent.click(screen.getByRole("radio", { name: "장마다 승인" }))
    fireEvent.click(screen.getByText("실행"))
    await waitFor(() => expect(transport.countOf("novel.run")).toBe(1))
    act(() => {
      transport.publish("novel.progress", { stage: "seeds", message: "씬 시드 3개" })
      transport.publish("novel.spending", { costUsd: 1.25 })
    })

    expect(transport.requests.find((request) => request.method === "novel.run")?.payload).toEqual({
      runMode: "chapter-approval",
      shouldResume: false,
    })
    expect(screen.getByText("씬 시드 · 씬 시드 3개")).toBeTruthy()
    expect(screen.getByText("아웃라인 ✓")).toBeTruthy()
    expect(screen.getByText("씬 시드 …")).toBeTruthy()
    expect(screen.getByText("$1.25")).toBeTruthy()
    expect((screen.getByRole("radio", { name: "끝까지" }) as HTMLButtonElement).disabled).toBe(true)

    await act(async () => run.finish())
    expect(await screen.findByText(/원고를 조립했습니다/)).toBeTruthy()
    expect(screen.getByText("실행")).toBeTruthy()
    expect(screen.getByText("초안 ✓")).toBeTruthy()
  })

  it("asks for the writer's answer at a gate and passes it on", async () => {
    const run = runThatWaits()
    const transport = drawerTransport({ "novel.run": run.answer })
    renderDrawer(transport)
    await screen.findByText("아웃라인")
    fireEvent.click(screen.getByText("실행"))
    await waitFor(() => expect(transport.countOf("novel.run")).toBe(1))

    act(() => transport.publish("novel.approval", { approvalId: "a1", kind: "chapter", info: "1장 세 씬을 썼습니다" }))
    expect(screen.getByText("장 승인을 기다립니다")).toBeTruthy()
    fireEvent.click(screen.getByText("승인하고 계속"))

    await waitFor(() => expect(transport.countOf("novel.approve")).toBe(1))
    expect(transport.requests.find((request) => request.method === "novel.approve")?.payload).toEqual({
      approvalId: "a1",
      isApproved: true,
    })
    expect(screen.queryByText("장 승인을 기다립니다")).toBeNull()
    await act(async () => run.finish())
  })

  it("pauses at the next scene boundary", async () => {
    const run = runThatWaits()
    const transport = drawerTransport({ "novel.run": run.answer, "novel.pause": () => ({ isRunning: true }) })
    renderDrawer(transport)
    await screen.findByText("아웃라인")
    fireEvent.click(screen.getByText("실행"))

    fireEvent.click(await screen.findByText("일시정지"))

    await waitFor(() => expect(transport.countOf("novel.pause")).toBe(1))
    expect(screen.getByText("씬 경계에서 멈추는 중…")).toBeTruthy()
    await act(async () => run.finish())
  })

  it("offers to continue an interrupted run", async () => {
    const transport = drawerTransport({
      "novel.status": () => ({
        stages,
        budgetUsd: 0,
        isRunning: false,
        resumable: { runMode: "outline-approval", completedStages: ["outline", "characters"] },
      }),
    })
    renderDrawer(transport)

    expect(await screen.findByText("끊긴 실행이 있습니다. 끝난 단계: 아웃라인, 인물")).toBeTruthy()
    expect(screen.getByText(/상한 없음/)).toBeTruthy()
    fireEvent.click(screen.getByText("이어 가기"))

    await waitFor(() => expect(transport.countOf("novel.run")).toBe(1))
    expect(transport.requests.find((request) => request.method === "novel.run")?.payload).toEqual({
      runMode: "outline-approval",
      shouldResume: true,
    })
  })

  it("hands over the assembled manuscript as a file", async () => {
    const createObjectURL = vi.fn(() => "blob:manuscript")
    const revokeObjectURL = vi.fn()
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }))
    const clicked: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download)
    })
    const transport = drawerTransport({
      "manuscript.export": () => ({ isReady: true, projectName: "달빛 서점", markdown: "# 달빛 서점" }),
    })
    renderDrawer(transport)

    fireEvent.click(await screen.findByText("원고 받기 (.md)"))

    expect(await screen.findByText("원고를 파일로 내보냅니다.")).toBeTruthy()
    expect(clicked).toEqual(["달빛 서점.md"])
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:manuscript")
    click.mockRestore()
    vi.unstubAllGlobals()
  })

  it("says when no manuscript has been assembled yet", async () => {
    renderDrawer(drawerTransport({ "manuscript.export": () => ({ isReady: false, reason: "not-assembled" }) }))

    fireEvent.click(await screen.findByText("원고 받기 (.md)"))

    expect(await screen.findByText(/조립된 원고가 아직 없습니다/)).toBeTruthy()
  })

  it("shows why a run could not start", async () => {
    const transport = drawerTransport({
      "novel.run": () => {
        throw new Error("CLI 가 이 작품을 쓰는 중입니다.")
      },
    })
    renderDrawer(transport)
    await screen.findByText("아웃라인")

    fireEvent.click(screen.getByText("실행"))

    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByRole("alert").textContent).toContain("CLI 가 이 작품을 쓰는 중입니다.")
    expect(screen.getByText("실행")).toBeTruthy()
  })
})
