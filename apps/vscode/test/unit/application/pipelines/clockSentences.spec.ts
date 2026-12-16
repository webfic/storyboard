import { describe, expect, it } from "vitest"

import { findClockSentences, findCopiedBeatTimes } from "../../../../../../packages/story-drafts/src/pipeline/clockSentences"
import {
  findClockSentenceViolations,
  validateExpandedSection
} from "../../../../../../packages/story-drafts/src/pipeline/sectionValidation"
import { resolveSceneGenerationTuning } from "../../../../../../packages/story-drafts/src/pipeline/sceneGenerationTuning"

const beatTimes: readonly string[] = [
  "오후 3시 40분",
  "오후 3시 40분, 직후",
  "오후 4시, 수업이 끝난 뒤",
  "밤 11시",
  "밤 11시 반",
  "23:50"
]

describe("findClockSentences", () => {
  it.each([
    "오후 3시 40분이었다.",
    "3시 40분이었다.",
    "오후 3시 40분.",
    "밤 11시, 거실이었다.",
    "11시 직후였다.",
    "밤 11시가 되었다.",
    "열한 시 반.",
    "세 시 사십 분이었다.",
    "11시를 막 넘긴 시각이었다.",
    "11시, 문이 열렸다.",
    "23:50."
  ])("counts «%s» as a sentence that reads out a beat time (#328)", (sentence) => {
    expect(findClockSentences(`비가 왔다. ${sentence} 개가 짖었다.`, beatTimes)).toEqual([sentence])
  })

  it.each([
    "시계가 11시를 가리켰다.",
    "11시가 되자 셋은 자리에서 일어났다.",
    "11시간을 걸었다.",
    "밤이 깊었다.",
    "오후 5시였다.",
    "“밤 11시.”",
    "⟪시각: 밤 11시 / 장소: 거실⟫"
  ])("leaves «%s» alone", (sentence) => {
    expect(findClockSentences(`비가 왔다.\n${sentence}\n개가 짖었다.`, beatTimes)).toEqual([])
  })

  it("finds nothing when no beat carries a clock time", () => {
    expect(findClockSentences("밤 11시였다.", ["늦은 밤", "다음 날 아침"])).toEqual([])
  })
})

describe("findCopiedBeatTimes", () => {
  it("finds a time value copied with its qualifier (#328)", () => {
    expect(findCopiedBeatTimes("오후 3시 40분,  직후였다. 문이 열렸다.", beatTimes)).toEqual([
      "오후 3시 40분, 직후"
    ])
  })

  it("ignores values without a qualifier, dialogue and coordinate markers", () => {
    const text: string =
      "⟪시각: 오후 3시 40분, 직후⟫\n밤 11시 공기가 찼다. “오후 3시 40분, 직후라고 적어.”"

    expect(findCopiedBeatTimes(text, beatTimes)).toEqual([])
  })
})

describe("clock sentences in the generated text", () => {
  const tuning = resolveSceneGenerationTuning()

  it("lets one clock sentence pass and rejects more, quoting them", () => {
    expect(
      findClockSentenceViolations({ text: "밤 11시였다. 비가 왔다.", beatTimes, tuning })
    ).toEqual([])

    const [violation] = findClockSentenceViolations({
      text: "3시 40분이었다. 문이 열렸다.\n\n밤 11시, 거실이었다.",
      beatTimes,
      tuning
    })
    expect(violation?.kind).toBe("clock-sentence")
    expect(violation?.detail).toContain("2번")
    expect(violation?.detail).toContain("«밤 11시, 거실이었다.»")
  })

  it("rejects a single copied time value", () => {
    const violations = findClockSentenceViolations({
      text: "오후 3시 40분, 직후였다. 문이 열렸다.",
      beatTimes,
      tuning
    })

    expect(violations.map((violation) => violation.kind)).toEqual(["clock-sentence"])
    expect(violations[0]?.detail).toContain("«오후 3시 40분, 직후»")
  })

  it("rejects an expanded section that keeps the skeleton's clock sentences (#328)", () => {
    const section: string = "3시 40분이었다.\n\n밤 11시, 거실이었다."
    const violations = validateExpandedSection({
      skeleton: section,
      section,
      expanded: "3시 40분이었다. 창이 흔들렸다.\n\n밤 11시, 거실이었다. 불이 꺼졌다.",
      characters: [],
      targetLength: 10,
      beatTimes
    })

    expect(violations.map((violation) => violation.kind)).toContain("clock-sentence")
  })
})
