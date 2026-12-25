import { describe, expect, it } from "vitest"

import {
  DraftParagraphRevisionPrompt,
  type DraftParagraphRevisionInput
} from "../../../../../../../packages/story-ai/src/prompts/draftParagraphRevision"
import { DraftRevisionPrompt } from "../../../../../../../packages/story-ai/src/prompts/draftRevision"

describe("DraftParagraphRevisionPrompt golden", () => {
  const full: DraftParagraphRevisionInput = {
    numberedParagraphs: "[1] 엘리아가 교실로 들어왔다.\n\n[2] 준이 따라왔다.",
    paragraphCount: 2,
    format: "novel",
    instructions: ["설정 모순: 눈동자 색을 녹색으로", "반복 줄이기"],
    intent: "주인공 소개",
    beats: ["엘리아가 교실에 들어온다", "준이 따라 들어와 사과하고 분위기가 풀린다"],
    facts: ["엘리아 — 눈동자 색: 녹색", "도시는 항구다"],
    characterCards: ["[엘리아] 역할: main\n말투: 짧은 존댓말", "[준] 역할: side"],
    precedingText: "복도에는 아무도 없었다.",
    followingText: "준이 창밖을 보며 물었다."
  }
  const bare: DraftParagraphRevisionInput = {
    numberedParagraphs: "[1] 본문만.",
    paragraphCount: 1,
    format: "screenplay",
    instructions: ["한 가지 지시"],
    intent: "   ",
    facts: []
  }

  it.each(["generic", "xs", "rich"] as const)("renders every block for the %s variant", (variant) => {
    expect(DraftParagraphRevisionPrompt.build(full, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("leaves optional blocks out for the %s variant", (variant) => {
    expect(DraftParagraphRevisionPrompt.build(bare, variant)).toMatchSnapshot()
  })

  it("tells a call on gathered paragraphs what they are, and keeps the opening the section calls share (#384)", () => {
    const section = DraftParagraphRevisionPrompt.build(full)
    const { precedingText, followingText, ...withoutSeams } = full
    const gathered = DraftParagraphRevisionPrompt.build({ ...withoutSeams, isGathered: true })

    expect(gathered.system).toBe(section.system)
    expect(gathered.userPrefix).toBe(section.userPrefix)
    expect(gathered.user).toMatchSnapshot()
    expect(section.user).not.toContain("(중략)")
  })

  it("shares its length limit and its context with the rewrite of a whole section", () => {
    const whole = DraftRevisionPrompt.build({ ...full, body: "엘리아가 교실로 들어왔다.\n\n준이 따라왔다." })

    expect(DraftParagraphRevisionPrompt.config).toEqual(DraftRevisionPrompt.config)
    expect(DraftParagraphRevisionPrompt.build(full).userPrefix).toBe(whole.userPrefix)
  })
})
