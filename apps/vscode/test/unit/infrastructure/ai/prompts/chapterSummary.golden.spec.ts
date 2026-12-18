import { describe, expect, it } from "vitest"

import { ChapterSummaryPrompt } from "../../../../../../../packages/story-ai/src/prompts/chapterSummary"

describe("ChapterSummaryPrompt golden", () => {
  const input = { chapterTitle: "3장 폭우", body: "비가 쏟아졌다.\n\n엘리아는 창가에 서 있었다." }

  it.each(["generic", "xs", "rich"] as const)("renders the %s variant", (variant) => {
    expect(ChapterSummaryPrompt.build(input, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("tells the %s variant to leave out what the author dropped (#339)", (variant) => {
    const prompt = ChapterSummaryPrompt.build({ ...input, leaveOut: ["엘리아가 우산을 잃었다"] }, variant)

    expect(prompt.user).toContain("[요약에 넣지 않을 것]")
    expect(prompt.user).toContain("- 엘리아가 우산을 잃었다")
    expect(ChapterSummaryPrompt.build({ ...input, leaveOut: [] }, variant)).toEqual(ChapterSummaryPrompt.build(input, variant))
  })
})
