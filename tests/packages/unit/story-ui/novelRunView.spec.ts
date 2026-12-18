import { describe, expect, it } from "vitest"

import {
  budgetPercentOf,
  parseNovelApproval,
  parseNovelFinish,
  parseNovelProgress,
  parseNovelSpending,
  stagesBefore,
  stageStatesOf,
} from "../../../../packages/story-ui/src/lib/novelRunView"

const plan = ["outline", "characters", "seeds", "chapters"] as const

describe("novel run view", () => {
  it("marks each stage done, current or waiting", () => {
    expect(stageStatesOf(plan, new Set(["outline"]), "characters")).toEqual(["done", "current", "waiting", "waiting"])
    expect(stageStatesOf(plan, new Set(), undefined)).toEqual(["waiting", "waiting", "waiting", "waiting"])
  })

  it("takes every stage before the one in progress as finished", () => {
    expect(stagesBefore(plan, "seeds")).toEqual(["outline", "characters"])
    expect(stagesBefore(plan, "review")).toEqual([])
  })

  it("measures spending against the budget, or not at all without one", () => {
    expect(budgetPercentOf(5, 20)).toBe(25)
    expect(budgetPercentOf(30, 20)).toBe(100)
    expect(budgetPercentOf(5, 0)).toBeUndefined()
  })

  it("reads the run's events and drops malformed ones", () => {
    expect(parseNovelProgress({ stage: "chapters", message: "001 씬" })).toEqual({ stage: "chapters", message: "001 씬" })
    expect(parseNovelProgress({ stage: "nowhere", message: "x" })).toBeUndefined()
    expect(parseNovelApproval({ approvalId: "a1", kind: "chapter", info: "1장" })).toEqual({
      approvalId: "a1",
      kind: "chapter",
      info: "1장",
    })
    expect(parseNovelApproval({ approvalId: "a1", kind: "other", info: "" })).toBeUndefined()
    expect(parseNovelSpending({ costUsd: 0.25 })).toBe(0.25)
    expect(parseNovelSpending({})).toBeUndefined()
    expect(parseNovelFinish({ outcome: "paused", message: "멈춤", costUsd: 1, budgetUsd: 2, isOverBudget: false })).toEqual({
      outcome: "paused",
      message: "멈춤",
      costUsd: 1,
      budgetUsd: 2,
      isOverBudget: false,
    })
    expect(parseNovelFinish({ outcome: "paused" })).toBeUndefined()
  })
})
