import { describe, expect, it } from "vitest"

import { buildSkeletonContext } from "../../../../../../packages/story-drafts/src/pipeline/scene/skeletonChecks"

describe("buildSkeletonContext (#339)", () => {
  it("puts the time between scenes after the story so far", () => {
    const context = buildSkeletonContext("[앞 이야기]\n하나가 항구를 떠났다.", {
      canonFactLines: ["하나 — 나이: 열일곱"],
      chronologyLines: ["앞 씬과의 사이: 사흘 뒤, 저녁", "하루 전, 준: 배를 고친다 · 시점 인물은 모름"]
    })

    expect(context?.split("\n\n").map((section) => section.split("\n")[0])).toEqual(["[설정 메모]", "[앞 이야기]", "[씬 사이]"])
    expect(context).toContain("- 앞 씬과의 사이: 사흘 뒤, 저녁\n- 하루 전, 준: 배를 고친다 · 시점 인물은 모름\n(")
  })

  it("is the same as before without a chronology", () => {
    expect(buildSkeletonContext("앞 이야기", { canonFactLines: [] })).toBe("앞 이야기")
    expect(buildSkeletonContext(undefined, { chronologyLines: [] })).toBeUndefined()
  })
})
