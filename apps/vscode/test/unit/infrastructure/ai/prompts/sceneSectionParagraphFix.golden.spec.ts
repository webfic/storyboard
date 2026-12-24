import { describe, expect, it } from "vitest"

import { SceneSectionExpansionPrompt } from "../../../../../../../packages/story-ai/src/prompts/sceneSectionExpansion"
import {
  SceneSectionParagraphFixPrompt,
  type SceneSectionParagraphFixInput
} from "../../../../../../../packages/story-ai/src/prompts/sceneSectionParagraphFix"

describe("SceneSectionParagraphFixPrompt golden", () => {
  const full: SceneSectionParagraphFixInput = {
    section: "엘리아가 등대 문을 연다.\n“왔어?” 준이 묻는다.",
    numberedParagraphs: "[1] 엘리아가 등대 문을 열었다.\n\n[2] “왔어?” 준이 서재에서 물었다.",
    paragraphCount: 2,
    reasons: ["좌표와 공간 사실에 없는 공간을 세웠습니다 (서재)", "서술에서 같은 틀을 되풀이했습니다"],
    backgroundFacts: ["등대는 2층이다"],
    castFacts: ["준: 등대지기"],
    skeletonFacts: ["준은 3년째 등대에 산다"],
    sceneCoordinates: ["비트 1: 저녁, 등대 1층 ← 이번 구간"],
    catchphraseLimits: ["엘리아 «그럼 그렇지» 1번까지"],
    sentenceFrameLimit: "«뿐이»·«게 아니» 각각 1번까지",
    withheldAddressTerms: ["등대 아저씨"],
    precedingText: "길에는 아무도 없었다.",
    followingText: "준이 등불을 들었다."
  }
  const bare: SceneSectionParagraphFixInput = {
    section: "엘리아가 문을 연다.",
    numberedParagraphs: "[1] 엘리아가 문을 열었다.",
    paragraphCount: 1,
    reasons: ["한글 자모가 홀로 떨어져 글자가 깨졌습니다"]
  }

  it.each(["generic", "xs", "rich"] as const)("renders every block for the %s variant", (variant) => {
    expect(SceneSectionParagraphFixPrompt.build(full, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("leaves optional blocks out for the %s variant", (variant) => {
    expect(SceneSectionParagraphFixPrompt.build(bare, variant)).toMatchSnapshot()
  })

  it("samples and stops like the expansion it repairs", () => {
    const { temperature, maxTokens } = SceneSectionExpansionPrompt.config

    expect(SceneSectionParagraphFixPrompt.config).toEqual({ temperature, maxTokens })
  })
})
