import { describe, expect, it } from "vitest"

import { SceneSectionExpansionPrompt } from "../../../../../../../packages/story-ai/src/prompts/sceneSectionExpansion"
import {
  SceneSectionFillPrompt,
  type SceneSectionFillInput
} from "../../../../../../../packages/story-ai/src/prompts/sceneSectionFill"

describe("SceneSectionFillPrompt golden", () => {
  const full: SceneSectionFillInput = {
    section: "엘리아가 등대 문을 연다.\n“왔어?” 준이 묻는다.",
    numberedParagraphs: "[1] 엘리아가 등대 문을 열었다.\n\n[2] “왔어?” 준이 물었다.",
    paragraphCount: 2,
    missingLength: 1200,
    reasons: ["목표 3,000자에 크게 못 미칩니다 (1,800자)"],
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
  const bare: SceneSectionFillInput = {
    section: "엘리아가 문을 연다.",
    numberedParagraphs: "[1] 엘리아가 문을 열었다.",
    paragraphCount: 1,
    missingLength: 300,
    reasons: ["목표 800자에 크게 못 미칩니다 (500자)"]
  }

  it.each(["generic", "xs", "rich"] as const)("renders every block for the %s variant", (variant) => {
    expect(SceneSectionFillPrompt.build(full, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("leaves optional blocks out for the %s variant", (variant) => {
    expect(SceneSectionFillPrompt.build(bare, variant)).toMatchSnapshot()
  })

  it("samples like the expansion it fills, with little reasoning before the answer", () => {
    const { temperature, maxTokens } = SceneSectionExpansionPrompt.config

    expect(SceneSectionFillPrompt.config).toEqual({ temperature, maxTokens, reasoningEffort: "low" })
  })
})
