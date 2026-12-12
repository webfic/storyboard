import { describe, expect, it } from "vitest"

import { isResumable } from "@storyboard/story-model"
import type { NovelRunState } from "@storyboard/story-model"

const baseState: NovelRunState = {
  version: "1.0.0",
  runId: "run-1",
  startedAt: "2026-06-20T00:00:00.000Z",
  updatedAt: "2026-06-20T00:00:00.000Z",
  runMode: "auto",
  status: "paused",
  completedStages: [],
  nextChapterIndex: 0
}

describe("isResumable", () => {
  it("is true only for paused or failed states", () => {
    expect(isResumable(undefined)).toBe(false)
    expect(isResumable({ ...baseState, status: "paused" })).toBe(true)
    expect(isResumable({ ...baseState, status: "failed" })).toBe(true)
    expect(isResumable({ ...baseState, status: "done" })).toBe(false)
    expect(isResumable({ ...baseState, status: "running" })).toBe(false)
  })
})
