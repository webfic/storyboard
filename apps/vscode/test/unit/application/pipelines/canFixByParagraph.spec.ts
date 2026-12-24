import { describe, expect, it } from "vitest"

import {
  canFixByParagraph,
  type SectionViolation,
  validateExpandedSection
} from "../../../../../../packages/story-drafts/src/pipeline/sectionValidation"

describe("canFixByParagraph", () => {
  const violationOf = (kind: SectionViolation["kind"]): SectionViolation => ({ kind, detail: "어김" })
  const storm: string = "파도가 방파제를 세 번 넘어왔다. 엘리아는 난간을 붙잡고 숨을 골랐다. ".repeat(12)

  it.each([
    "place",
    "foreign-script",
    "broken-hangul",
    "catchphrase",
    "sentence-frame",
    "clock-sentence",
    "address"
  ] as const)("fixes %s in its paragraphs", (kind) => {
    expect(canFixByParagraph([violationOf(kind)])).toBe(true)
  })

  it.each([
    "cast",
    "lost-dialogue",
    "scene-breaks",
    "too-short",
    "runs-ahead",
    "repeats-previous",
    "repetition"
  ] as const)("does not fix %s in a few paragraphs", (kind) => {
    expect(canFixByParagraph([violationOf(kind)])).toBe(false)
  })

  it("needs every violation of the section to be fixable", () => {
    expect(canFixByParagraph([violationOf("place"), violationOf("sentence-frame")])).toBe(true)
    expect(canFixByParagraph([violationOf("place"), violationOf("too-short")])).toBe(false)
    expect(canFixByParagraph([])).toBe(false)
  })

  it("fixes a repeat at the seam before the section", () => {
    const violations: SectionViolation[] = validateExpandedSection({
      skeleton: "엘리아가 등대로 간다.\n\n준이 등불을 켠다.",
      section: "준이 등불을 켠다.",
      expanded: "파도가 방파제를 세 번 때렸다. 준은 등불을 켰다.",
      previousSection: "엘리아는 등대로 걸었다. 파도가 방파제를 세 번 넘어왔다.",
      characters: [],
      targetLength: 10
    })

    expect(violations.map((violation) => violation.kind)).toEqual(["repeats-previous"])
    expect(canFixByParagraph(violations)).toBe(true)
  })

  it("fixes a repeat at the seam after the section", () => {
    const violations: SectionViolation[] = validateExpandedSection({
      skeleton: "엘리아가 등대로 간다.\n\n준이 등불을 켠다.",
      section: "엘리아가 등대로 간다.",
      expanded: "엘리아는 등대로 걸었다. 파도가 방파제를 세 번 넘어왔다.",
      nextSection: "파도가 방파제를 세 번 때렸다. 준은 등불을 켰다.",
      characters: [],
      targetLength: 10
    })

    expect(violations.map((violation) => violation.kind)).toEqual(["repeats-previous"])
    expect(canFixByParagraph(violations)).toBe(true)
  })

  it("writes a section that copies hundreds of characters from its neighbour as a whole", () => {
    const violations: SectionViolation[] = validateExpandedSection({
      skeleton: "엘리아가 등대로 간다.\n\n준이 등불을 켠다.",
      section: "준이 등불을 켠다.",
      expanded: `${storm}준은 등불을 켰다.`,
      previousSection: storm,
      characters: [],
      targetLength: 10
    })

    expect(violations.some((violation) => violation.detail.includes("직전 구간을 약"))).toBe(true)
    expect(canFixByParagraph(violations)).toBe(false)
  })
})
