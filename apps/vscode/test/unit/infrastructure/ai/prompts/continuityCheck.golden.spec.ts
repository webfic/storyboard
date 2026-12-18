import { describe, expect, it } from "vitest"

import { ContinuityCheckPrompt } from "../../../../../../../packages/story-ai/src/prompts/continuityCheck"

describe("ContinuityCheckPrompt golden", () => {
  const body = "<!-- scene: 001 -->\n엘리아는 변호사였다."
  const facts = ["엘리아는 의사다", "도시는 항구다"]

  it.each(["generic", "xs", "rich"] as const)("renders scene markers for the %s variant", (variant) => {
    expect(ContinuityCheckPrompt.build(body, facts, variant, true)).toMatchSnapshot()
  })

  it.each(["generic", "xs", "rich"] as const)("leaves the marker line out for the %s variant", (variant) => {
    expect(ContinuityCheckPrompt.build(body, facts, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("renders empty facts for the %s variant", (variant) => {
    expect(ContinuityCheckPrompt.build(body, [], variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("numbers the secrets of the chronology for the %s variant (#339)", (variant) => {
    const secrets = ["7년 전, 준: 준이 남의 편지를 숨긴다 · 아는 인물: 준", "2일째, 소라: 소라가 섬을 떠난다 · 아는 인물: 소라"]

    expect(ContinuityCheckPrompt.build(body, facts, variant, false, secrets)).toMatchSnapshot()
  })

  it("renders exactly the old prompt without secrets (#339)", () => {
    expect(ContinuityCheckPrompt.build(body, facts, "generic", false, [])).toEqual(ContinuityCheckPrompt.build(body, facts))
  })
})
