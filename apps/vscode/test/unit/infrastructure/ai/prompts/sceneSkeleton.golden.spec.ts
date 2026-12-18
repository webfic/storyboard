import { describe, expect, it } from "vitest"

import { SceneSkeletonPrompt, type SceneSkeletonInput } from "../../../../../../../packages/story-ai/src/prompts/sceneSkeleton"
import { createEmptyBackground } from "@storyboard/story-format";

describe("SceneSkeletonPrompt golden", () => {
  const emptyBackground = createEmptyBackground("scene-default", "미정")
  const full: SceneSkeletonInput = {
    narrativeSource: "1. 하나가 문을 연다\n2. 준이 들어온다",
    design: "목적: 재회\n갈등: 오해",
    personas: new Map([
      ["하나", "말투: 짧고 단호함"],
      ["준", ""]
    ]),
    catchphrases: new Map([["하나", ["뭐 별거는 아닌데"]]]),
    characterKnowledge: new Map([["준", ["하나가 편지를 받았다"]]]),
    speechToOthers: new Map([["하나", ["준에게: 반말, '선배'라고만 부름"]]]),
    background: {
      ...emptyBackground,
      description: ["비 내리는 부두", "낡은 창고"],
      layout: ["창고 출입문은 바다 쪽 하나"],
      rules: ["밤에는 경비가 부두 끝 초소에 있다"]
    },
    previousContext: "둘은 어제 다퉜다.",
    endState: "준이 문을 닫고 나간다.",
    grounding: { incident: "편지가 도착했다", place: "부두 창고" },
    style: {
      narration: { person: "first", knowledge: "witnessed", tense: "present", focal: "하나", voice: ["건조한 단문"] },
      genre: "로맨스",
      craftContract: { banTelling: false, actionClarity: true }
    },
    targetLength: 2500,
    retryReasons: ["인물 재등장", "종료 지점 초과"]
  }
  const bare: SceneSkeletonInput = { narrativeSource: "사건 하나", personas: new Map(), background: emptyBackground }

  it.each(["generic", "xs", "rich"] as const)("renders every block for the %s variant", (variant) => {
    expect(SceneSkeletonPrompt.build(full, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("guards personal facts and lists the card facts for the %s variant (#258)", (variant) => {
    const rendered: string = JSON.stringify(
      SceneSkeletonPrompt.build({ ...bare, castFacts: ["하나 — 설명: 지난봄 이 집에 들어왔다"] }, variant)
    )

    expect(rendered).toContain("[인물 사실")
    expect(rendered).toContain("하나 — 설명: 지난봄 이 집에 들어왔다")
    expect(rendered).toMatch(/신상\(나이/)
  })

  it("leaves the card facts block out when there are none (#258)", () => {
    expect(JSON.stringify(SceneSkeletonPrompt.build(bare, "generic"))).not.toContain("[인물 사실 —")
  })

  it.each(["generic", "xs"] as const)("asks for breaks only at the planned segments for the %s variant", (variant) => {
    const planned = SceneSkeletonPrompt.build(
      { ...bare, narrativeSource: "⟪대목 1⟫\n사건 하나\n\n⟪대목 2⟫\n사건 둘", plannedBreaks: true },
      variant
    )

    expect(planned).toMatchSnapshot()
    expect(JSON.stringify(planned)).not.toContain("⟪시각:")
  })

  it.each(["generic", "xs"] as const)("continues the prior skeleton and stops before the next call for the %s variant", (variant) => {
    const bundled = SceneSkeletonPrompt.build(
      {
        ...bare,
        narrativeSource: "⟪대목 2⟫\n사건 둘",
        plannedBreaks: true,
        priorSkeleton: "⟪대목 1⟫\n하나가 문을 열었다.",
        nextBeat: "사건 셋",
        targetLength: 800
      },
      variant
    )

    expect(bundled).toMatchSnapshot()
    expect(JSON.stringify(bundled)).toContain("[앞 대목까지 쓴 뼈대]")
  })

  it.each(["generic", "xs"] as const)("tells the %s variant its catchphrase budget (#313)", (variant) => {
    const prompt = SceneSkeletonPrompt.build(
      { ...bare, catchphraseBudgets: [{ characterName: "엘리아", phrases: ["세기의 철학자", "평민"], limit: 3 }] },
      variant
    )

    expect(JSON.stringify(prompt)).toContain("[입버릇 한도")
    expect(JSON.stringify(prompt)).toContain("엘리아: «세기의 철학자»·«평민» 모두 합쳐 3번까지")
    expect(JSON.stringify(SceneSkeletonPrompt.build(bare, variant))).not.toContain("[입버릇 한도")
  })

  it.each(["generic", "xs"] as const)("explains the events set apart from the order to the %s variant (#333)", (variant) => {
    const systemOf = (asides?: SceneSkeletonInput["asides"]): string =>
      JSON.stringify(SceneSkeletonPrompt.build({ ...bare, ...(asides === undefined ? {} : { asides }) }, variant))

    expect(systemOf()).not.toContain("회상에서 돌아옴")
    expect(systemOf(["past"])).toContain("회상에서 돌아옴")
    expect(systemOf(["past"])).not.toContain("앞 대목과 같은 때 다른 곳")
    expect(systemOf(["meanwhile"])).toContain("앞 대목과 같은 때 다른 곳")
  })

  it.each(["generic", "xs"] as const)("explains the off-screen lines to the %s variant only when the scene has them (#339)", (variant) => {
    const text = (hasOffscreen: boolean): string =>
      JSON.stringify(SceneSkeletonPrompt.build({ ...bare, ...(hasOffscreen ? { hasOffscreen } : {}) }, variant))

    expect(text(false)).not.toContain("화면 밖")
    expect(text(true)).toContain("(화면 밖: …)")
    expect(text(true)).toContain("알게 됨")
  })

  it.each(["generic", "xs"] as const)("leaves optional blocks out for the %s variant", (variant) => {
    expect(SceneSkeletonPrompt.build(bare, variant)).toMatchSnapshot()
    expect(
      SceneSkeletonPrompt.build(
        { ...bare, design: "", previousContext: "", endState: "", targetLength: 0, retryReasons: [], grounding: {} },
        variant
      )
    ).toMatchSnapshot()
  })
})
