import { describe, expect, it } from "vitest"

import { type DraftRevisionInput } from "@storyboard/story-ai"
import { DraftRevisionPrompt } from "../../../../../../../packages/story-ai/src/prompts/draftRevision"

describe("DraftRevisionPrompt golden", () => {
  const full: DraftRevisionInput = {
    body: "엘리아가 교실로 들어왔다.\n\n---\n\n준이 따라왔다.",
    format: "novel",
    instructions: ["설정 모순: 눈동자 색을 녹색으로", "반복 줄이기"],
    intent: "주인공 소개",
    beats: ["엘리아가 교실에 들어온다", "준이 따라 들어와 사과하고 분위기가 풀린다"],
    facts: ["엘리아 — 눈동자 색: 녹색", "도시는 항구다"],
    characterCards: ["[엘리아] 역할: main\n말투: 짧은 존댓말", "[준] 역할: side"],
    precedingText: "복도에는 아무도 없었다.",
    followingText: "준이 창밖을 보며 물었다. \"어제 일 말인데.\""
  }
  const bare: DraftRevisionInput = {
    body: "본문만.",
    format: "screenplay",
    instructions: ["한 가지 지시"],
    intent: "   ",
    facts: []
  }

  it.each(["generic", "xs", "rich"] as const)("renders every block for the %s variant", (variant) => {
    expect(DraftRevisionPrompt.build(full, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("leaves optional blocks out for the %s variant", (variant) => {
    expect(DraftRevisionPrompt.build(bare, variant)).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, characterCards: [] }, variant)).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, intent: "", facts: ["사실 하나"] }, variant)).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, characterCards: ["[준] 역할: side"] }, variant)).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, beats: [] }, variant)).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, precedingText: "", followingText: "" }, variant)).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, followingText: "뒤 구간." }, variant)).toMatchSnapshot()
  })

  it("renders an empty instruction list", () => {
    expect(DraftRevisionPrompt.build({ ...full, instructions: [] })).toMatchSnapshot()
    expect(DraftRevisionPrompt.build({ ...bare, instructions: [] })).toMatchSnapshot()
  })

  it("defaults to the generic variant", () => {
    expect(DraftRevisionPrompt.build(full)).toMatchSnapshot()
  })
})
