import { describe, expect, it, vi } from "vitest"

import { NodeUri } from "../../../../packages/story-host-node/src/nodeUri"
import { NovelRpc } from "../../../../packages/story-rpc-host/src/novelRpcHandlers"

const workspaceRoot = NodeUri.file("/ws")

interface PublishedEvent {
  readonly method: string
  readonly payload: unknown
}

interface NovelRunOptionsSeen {
  readonly runMode: string
  readonly resumeState?: unknown
  readonly onProgress: (stage: string, message: string) => void
  readonly onSpendingChange: (reading: { costUsd: number }) => void
  readonly requestApproval: (kind: string, info: string) => Promise<boolean>
  readonly shouldPause: () => boolean
}

interface NovelRpcUnderTest {
  readonly rpc: NovelRpc
  readonly handlers: ReturnType<NovelRpc["handlers"]>
  readonly novel: Record<string, ReturnType<typeof vi.fn>>
  readonly runGate: { hold: ReturnType<typeof vi.fn> }
  readonly published: PublishedEvent[]
}

const completedRun = {
  outcome: "completed",
  message: "끝났습니다.",
  spending: { costUsd: 1.5, budgetUsd: 20, isOverBudget: false },
}

function novelRpc(
  overrides: Record<string, unknown> = {},
  { isLockFree = true }: { isLockFree?: boolean } = {}
): NovelRpcUnderTest {
  const published: PublishedEvent[] = []
  const novel = {
    run: vi.fn(async () => completedRun),
    findResumableRun: vi.fn(async () => undefined),
    readRunBudgetUsd: vi.fn(() => 20),
    ...overrides,
  }
  const runGate = {
    hold: vi.fn(async (_root: unknown, _label: string, run: () => Promise<unknown>) =>
      isLockFree ? { ok: true, value: await run() } : { ok: false, message: "CLI 가 쓰는 중입니다." }
    ),
  }
  const rpc = new NovelRpc({
    novel: novel as never,
    project: { read: vi.fn(async () => ({ name: "작품" })) } as never,
    runGate: runGate as never,
    getProjectRoot: async (): Promise<NodeUri | undefined> => workspaceRoot,
    publish: (method: string, payload: unknown): void => {
      published.push({ method, payload })
    },
  })
  return {
    rpc,
    handlers: rpc.handlers(),
    novel: novel as Record<string, ReturnType<typeof vi.fn>>,
    runGate,
    published,
  }
}

function runOptionsOf(novel: Record<string, ReturnType<typeof vi.fn>>): NovelRunOptionsSeen {
  return novel.run.mock.calls[0][0] as NovelRunOptionsSeen
}

describe("novel rpc", () => {
  it("names the stages in force, the budget and an interrupted run", async () => {
    const { handlers } = novelRpc({
      findResumableRun: vi.fn(async () => ({
        runMode: "chapter-approval",
        completedStages: ["outline", "characters"],
        lastError: "끊김",
      })),
    })

    const status = (await handlers["novel.status"]({})) as {
      stages: { name: string; label: string }[]
      budgetUsd: number
      isRunning: boolean
      resumable?: unknown
    }

    expect(status.stages[0]).toEqual({ name: "outline", label: expect.any(String) })
    expect(status.budgetUsd).toBe(20)
    expect(status.isRunning).toBe(false)
    expect(status.resumable).toEqual({
      runMode: "chapter-approval",
      completedStages: ["outline", "characters"],
      lastError: "끊김",
    })
  })

  it("runs under the run lock and reports progress and spending as events", async () => {
    const { handlers, novel, runGate, published } = novelRpc({
      run: vi.fn(async (options: NovelRunOptionsSeen) => {
        options.onProgress("chapters", "001 씬")
        options.onSpendingChange({ costUsd: 0.4 })
        return completedRun
      }),
    })

    expect(await handlers["novel.run"]({ runMode: "auto", shouldResume: false })).toEqual({
      outcome: "completed",
      message: "끝났습니다.",
      costUsd: 1.5,
      budgetUsd: 20,
      isOverBudget: false,
    })
    expect(runGate.hold).toHaveBeenCalledWith(workspaceRoot, "novel generate", expect.any(Function))
    expect(runOptionsOf(novel).runMode).toBe("auto")
    expect(published).toEqual([
      { method: "novel.progress", payload: { stage: "chapters", message: "001 씬" } },
      { method: "novel.spending", payload: { costUsd: 0.4 } },
      {
        method: "novel.finished",
        payload: { outcome: "completed", message: "끝났습니다.", costUsd: 1.5, budgetUsd: 20, isOverBudget: false },
      },
    ])
  })

  it("continues the interrupted run only when asked to", async () => {
    const interrupted = { runMode: "auto", completedStages: ["outline"] }
    const { handlers, novel } = novelRpc({ findResumableRun: vi.fn(async () => interrupted) })

    await handlers["novel.run"]({ runMode: "auto", shouldResume: true })

    expect(runOptionsOf(novel).resumeState).toBe(interrupted)
  })

  it("refuses when another program holds the work", async () => {
    const { handlers, novel } = novelRpc({}, { isLockFree: false })

    await expect(handlers["novel.run"]({ runMode: "auto", shouldResume: false })).rejects.toThrow(
      "CLI 가 쓰는 중입니다."
    )
    expect(novel.run).not.toHaveBeenCalled()
  })

  it("waits for the writer's answer at a gate", async () => {
    let approval: Promise<boolean> | undefined
    let releaseRun: () => void = () => undefined
    const { handlers, published } = novelRpc({
      run: vi.fn(async (options: NovelRunOptionsSeen) => {
        approval = options.requestApproval("chapter", "1장을 썼습니다")
        await new Promise<void>((resolve) => {
          releaseRun = resolve
        })
        return completedRun
      }),
    })

    const running: Promise<unknown> = handlers["novel.run"]({ runMode: "chapter-approval", shouldResume: false })
    await vi.waitFor(() => expect(published).toHaveLength(1))
    const event = published[0].payload as { approvalId: string; kind: string; info: string }

    expect(event).toMatchObject({ kind: "chapter", info: "1장을 썼습니다" })
    expect(await handlers["novel.approve"]({ approvalId: event.approvalId, isApproved: true })).toEqual({
      isWaiting: true,
    })
    expect(await approval).toBe(true)
    expect(await handlers["novel.approve"]({ approvalId: event.approvalId, isApproved: true })).toEqual({
      isWaiting: false,
    })

    releaseRun()
    await running
  })

  it("pauses at the next scene boundary and turns down a waiting gate", async () => {
    let options: NovelRunOptionsSeen | undefined
    let approval: Promise<boolean> | undefined
    let releaseRun: () => void = () => undefined
    const { handlers } = novelRpc({
      run: vi.fn(async (seen: NovelRunOptionsSeen) => {
        options = seen
        approval = seen.requestApproval("outline", "아웃라인")
        await new Promise<void>((resolve) => {
          releaseRun = resolve
        })
        return { ...completedRun, outcome: "paused" }
      }),
    })

    const running: Promise<unknown> = handlers["novel.run"]({ runMode: "outline-approval", shouldResume: false })
    await vi.waitFor(() => expect(options).toBeDefined())

    expect(options?.shouldPause()).toBe(false)
    expect(await handlers["novel.pause"]({})).toEqual({ isRunning: true })
    expect(options?.shouldPause()).toBe(true)
    expect(await approval).toBe(false)
    expect(((await handlers["novel.status"]({})) as { isRunning: boolean }).isRunning).toBe(true)
    await expect(handlers["novel.run"]({ runMode: "auto", shouldResume: false })).rejects.toThrow(
      "장편 실행이 이미 돌고 있습니다."
    )

    releaseRun()
    expect(await running).toMatchObject({ outcome: "paused" })
    expect(await handlers["novel.pause"]({})).toEqual({ isRunning: false })
  })
})
