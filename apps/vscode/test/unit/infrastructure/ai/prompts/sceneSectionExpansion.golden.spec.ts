import { describe, expect, it } from "vitest"

import { SceneSectionExpansionPrompt, type SceneSectionExpansionInput } from "../../../../../../../packages/story-ai/src/prompts/sceneSectionExpansion"

describe("SceneSectionExpansionPrompt golden", () => {
  const full: SceneSectionExpansionInput = {
    skeleton: "하나가 문을 연다.\n---\n준이 들어온다.",
    section: "준이 들어온다.",
    previousSection: "하나는 문고리를 잡았다.",
    upcomingOpening: "준이 창가로 간다.",
    targetLength: 1500,
    backgroundFacts: ["해외 콘도 12층", "거실 통창 너머 바다"],
    castFacts: ["하나 — 속성: 나이=17"],
    catchphraseLimits: ["하나: «말도 안 돼» 모두 합쳐 2번까지"],
    sentenceFrameLimit: "서술에서 «괜히»·«그저» 같은 틀은 각각 1번까지",
    withheldAddressTerms: ["엘리트"],
    retryReasons: ["대사 반복", "분량 부족"],
    isUnderLengthRetry: true,
    style: {
      narration: { person: "first", knowledge: "witnessed", tense: "present", focal: "하나", voice: ["건조함"] },
      genre: "스릴러",
      styleConstraints: ["짧은 문장"],
      prohibitions: ["욕설"],
      targetWordCount: 4000,
      craftContract: { banTelling: false, motifRepeatLimit: 2, stockGestureBlacklist: [] }
    }
  }
  const bare: SceneSectionExpansionInput = { skeleton: "뼈대", section: "구간", targetLength: 800 }

  it.each(["generic", "xs", "rich"] as const)("renders every block for the %s variant", (variant) => {
    expect(SceneSectionExpansionPrompt.build(full, variant)).toMatchSnapshot()
  })

  it("explains the passages set apart from the order only when the scene has them (#333)", () => {
    const rendered = (asides: SceneSectionExpansionInput["asides"]): string =>
      JSON.stringify(SceneSectionExpansionPrompt.build({ ...bare, asides }, "generic"))

    expect(rendered([])).not.toContain("회상에서 돌아옴")
    expect(rendered(["past"])).toContain("회상에서 돌아옴")
    expect(rendered(["meanwhile"])).toContain("앞 대목과 같은 때 다른 곳")
  })

  it.each(["generic", "xs"] as const)("asks the %s variant for little narration only when the scene does (#403)", (variant) => {
    const lean = SceneSectionExpansionPrompt.build(
      { ...bare, purpose: "전화 한 통, 지문은 최소", isLeanNarration: true },
      variant
    )

    expect(lean).toMatchSnapshot()
    expect(JSON.stringify(lean)).toContain("전화 한 통, 지문은 최소")
    expect(JSON.stringify(lean)).not.toMatch(/내면으로 채워|묘사만 추가|약 800자/)
  })

  it("hands over the purpose without changing how an ordinary scene is filled (#403)", () => {
    const rendered = JSON.stringify(
      SceneSectionExpansionPrompt.build({ ...bare, purpose: "엘리아가 등대에 오른다" }, "generic")
    )

    expect(rendered).toContain("엘리아가 등대에 오른다")
    expect(rendered).toContain("그 사이를 감각 묘사·행동·내면으로 채워 장면을 완성하라")
    expect(rendered).toContain("약 800자")
  })

  it("tells a section whose neighbours are written separately what it cannot see and what is fixed (#378)", () => {
    expect(
      SceneSectionExpansionPrompt.build(
        { ...bare, isPreviousSectionUnseen: true, finishedNextOpening: "준은 창가에 섰다." },
        "generic"
      )
    ).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("leaves optional blocks out for the %s variant", (variant) => {
    expect(SceneSectionExpansionPrompt.build(bare, variant)).toMatchSnapshot()
    expect(
      SceneSectionExpansionPrompt.build(
        { ...bare, previousSection: "", retryReasons: [], style: { targetWordCount: 3000 } },
        variant
      )
    ).toMatchSnapshot()
  })
})
