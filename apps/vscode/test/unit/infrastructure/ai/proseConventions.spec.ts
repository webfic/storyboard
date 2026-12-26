import { describe, expect, it } from "vitest"

import { SceneDialoguePolishPrompt } from "../../../../../../packages/story-ai/src/prompts/sceneDialoguePolish"
import { SceneSectionExpansionPrompt } from "../../../../../../packages/story-ai/src/prompts/sceneSectionExpansion"
import { SceneSectionFillPrompt } from "../../../../../../packages/story-ai/src/prompts/sceneSectionFill"
import { SceneSectionParagraphFixPrompt } from "../../../../../../packages/story-ai/src/prompts/sceneSectionParagraphFix"
import { SceneSkeletonPrompt } from "../../../../../../packages/story-ai/src/prompts/sceneSkeleton"
import { createEmptyBackground } from "@storyboard/story-format";

describe("산문 규약 주입", () => {
  const background = createEmptyBackground("scene-default", "미정")

  const systems = {
    뼈대: SceneSkeletonPrompt.build({
      narrativeSource: "이준이 걷는다.",
      personas: new Map(),
      background
    }).system,
    대사다듬기: SceneDialoguePolishPrompt.build({
      numberedSkeleton: "이준이 걷는다.",
      character: { name: "이준", persona: "" },
      otherCharacters: []
    }).system,
    살붙임: SceneSectionExpansionPrompt.build({
      skeleton: "이준이 걷는다.",
      section: "이준이 걷는다.",
      previousSection: undefined,
      targetLength: 3000
    }).system,
    살붙임고침: SceneSectionParagraphFixPrompt.build({
      section: "이준이 걷는다.",
      numberedParagraphs: "[1] 이준이 걸었다.",
      paragraphCount: 1,
      reasons: ["외국 문자가 섞였습니다"]
    }).system,
    살붙임채움: SceneSectionFillPrompt.build({
      section: "이준이 걷는다.",
      numberedParagraphs: "[1] 이준이 걸었다.",
      paragraphCount: 1,
      missingLength: 300,
      reasons: ["목표 800자에 크게 못 미칩니다 (500자)"]
    }).system
  }

  for (const [stage, system] of Object.entries(systems)) {
    it(`pins past tense in the ${stage} prompt`, () => {
      expect(system).toContain("과거형")
    })

    it(`pins the quotation mark style in the ${stage} prompt`, () => {
      expect(system).toContain("곡선 큰따옴표")
    })

    it(`asks for exact stated counts in the ${stage} prompt (#326)`, () => {
      expect(system).toContain("실제로 세어 맞는 수를 적어라")
    })
  }
})
