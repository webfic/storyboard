import { afterEach, describe, expect, it, vi } from "vitest"

import { WorkChangeNotices, type WorkChange } from "../../../../packages/story-rpc-host/src/workChangeNotices"

afterEach(() => {
  vi.useRealTimers()
})

describe("work change notices", () => {
  it("tells card changes from scene changes and ignores the rest", () => {
    expect(WorkChangeNotices.classify("character/seorin.card/statements.yaml")).toBe("cards.listChanged")
    expect(WorkChangeNotices.classify("narrator\\main.card\\card.yaml")).toBe("cards.listChanged")
    expect(WorkChangeNotices.classify("/draft/001-first-night.md")).toBe("scenes.listChanged")
    expect(WorkChangeNotices.classify("scene/002-key.card/beats.yaml")).toBe("scenes.listChanged")
    expect(WorkChangeNotices.classify(".storyboard/structure.yaml")).toBe("scenes.listChanged")
    expect(WorkChangeNotices.classify(".storyboard/cache/storyboard.db")).toBeUndefined()
    expect(WorkChangeNotices.classify("notes.txt")).toBeUndefined()
  })

  it("reports a burst once per kind after it settles, and nothing after dispose", () => {
    vi.useFakeTimers()
    const changes: WorkChange[] = []
    const notices = new WorkChangeNotices({
      settleMs: 100,
      onChange: (change: WorkChange): void => {
        changes.push(change)
      },
    })

    notices.notice("draft/001.md")
    notices.notice("draft/001.md")
    notices.notice("character/hana.card/card.yaml")
    vi.advanceTimersByTime(50)
    expect(changes).toEqual([])
    vi.advanceTimersByTime(100)
    expect([...changes].sort()).toEqual(["cards.listChanged", "scenes.listChanged"])

    notices.notice("scene/003.card/beats.yaml")
    notices.dispose()
    vi.advanceTimersByTime(500)
    expect(changes).toHaveLength(2)
  })
})
