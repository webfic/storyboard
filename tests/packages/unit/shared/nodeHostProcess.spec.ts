import { hostname } from "node:os"
import { afterEach, describe, expect, it, vi } from "vitest"

import { NodeHostProcess } from "../../../../packages/story-host-node/src/nodeHostProcess"

const unusedPid: number = 2 ** 22 + 12345

afterEach(() => {
  vi.useRealTimers()
})

describe("NodeHostProcess", () => {
  it("names this machine and this process", () => {
    const hostProcess = new NodeHostProcess()

    expect(hostProcess.hostname).toBe(hostname())
    expect(hostProcess.pid).toBe(process.pid)
  })

  it("tells a running process from one that is not there", () => {
    const hostProcess = new NodeHostProcess()

    expect(hostProcess.isRunning(process.pid)).toBe(true)
    expect(hostProcess.isRunning(unusedPid)).toBe(false)
  })

  it("repeats a tick until it is disposed", () => {
    vi.useFakeTimers()
    const tick = vi.fn()
    const timer = new NodeHostProcess().repeatInBackground(100, tick)

    vi.advanceTimersByTime(250)
    timer.dispose()
    vi.advanceTimersByTime(500)

    expect(tick).toHaveBeenCalledTimes(2)
  })
})
