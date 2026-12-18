import { describe, expect, it } from "vitest"

import {
  ChronologyProposalPrompt,
  type ChronologyProposalPromptInput
} from "../../../../../../../packages/story-ai/src/prompts/chronologyProposal"

describe("ChronologyProposalPrompt golden (#339)", () => {
  const input: ChronologyProposalPromptInput = {
    work: ["제목: 등대의 섬", "로그라인: 하나가 섬으로 돌아온다"],
    characters: ["- hana: 하나 — 등대지기의 손녀", "- jun: 준 — 항구의 목수; 7년 전 편지를 숨겼다 (밝혀지는 씬: 004-letter)"],
    places: ["- harbor: 항구"],
    scenes: [
      "- 001-harbor «돌아온 날» · 인물: 하나 · 연대기: 1일째",
      "  1) 하나가 항구에 내린다",
      "- 002-market «사흘 뒤» · 때: 사흘 뒤 저녁 · 연대기: 놓이지 않음",
      "  1) 하나가 시장에서 준을 만난다 (저녁)"
    ],
    chronology: ["씬 001-harbor: 1일째"]
  }

  it.each(["generic", "xs"] as const)("renders every block for the %s variant", (variant) => {
    expect(ChronologyProposalPrompt.build(input, variant)).toMatchSnapshot()
  })

  it("says so when the chronology and the cast are empty, and leaves the places out", () => {
    const text: string = ChronologyProposalPrompt.build({ ...input, characters: [], places: [], chronology: [] }).user

    expect(text).toContain("[인물]\n(없음)")
    expect(text).toContain("[지금의 연대기]\n(비어 있음)")
    expect(text).not.toContain("[장소]")
  })
})
