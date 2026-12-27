import { describe, expect, it } from "vitest"

import {
  findBrokenGlyphSpans,
  findBrokenHangulSpans,
  findRareHangulSyllableSpans,
  type BrokenHangulSpan,
} from "../../../../../packages/story-drafts/src/pipeline/brokenHangul";

function textsOf(spans: readonly BrokenHangulSpan[]): string[] {
  return spans.map((span) => span.text)
}

describe("findRareHangulSyllableSpans", () => {
  it("finds the syllables outside the common 2,350 that broke in generated drafts (#188)", () => {
    const text: string = "성재는 벌써 반쯜 몸을 돌렸다. 길이 길게 느껴졠다. 잔을 부딫치고 이쪻에서 웃었다."

    expect(textsOf(findRareHangulSyllableSpans(text))).toEqual(["쯜", "졠", "딫", "쪻"])
  })

  it("leaves ordinary prose alone", () => {
    expect(findRareHangulSyllableSpans("반쯤 열린 문 너머로 잔이 부딪히는 소리가 났다.")).toEqual([])
  })

  it.each(["입김이 하얬다.", "뽀얬던 유리", "입술이 퍼렜다.", "벽지가 누렜다.", "머리가 허옜다."])(
    "leaves the past form of a color adjective alone: %s (#411)",
    (text) => {
      expect(findRareHangulSyllableSpans(text)).toEqual([])
    }
  )

  it("allows a rare syllable that the given text already uses, such as a name", () => {
    const text: string = "똠얌을 먹던 뙇이가 웃었다."

    expect(textsOf(findRareHangulSyllableSpans(text))).toEqual(["똠", "뙇"])
    expect(findRareHangulSyllableSpans(text, "인물: 뙇이, 음식: 똠얌")).toEqual([])
  })

  it("points at the spot with an excerpt around the syllable", () => {
    const [span] = findRareHangulSyllableSpans("집으로 돌아가는 길이 평소보다 길게 느껴졠다.")

    expect(span?.excerpt).toContain("느껴졠다")
  })
})

describe("findBrokenHangulSpans", () => {
  it.each([
    ["느껴ㅆ다", "ㅆ"],
    ["숨을 골랐ㅆ다", "ㅆ"],
    ["ㅈ금 갈게", "ㅈ"],
    ["알았ㅇ", "ㅇ"]
  ])("finds a letter stuck to a syllable: %s", (text, letter) => {
    expect(textsOf(findBrokenHangulSpans(text))).toEqual([letter])
  })

  it.each(["사전의 ㄹ 칸을 폈다.", "알았어 ㅋ", "“알았어 ㅠ”", "‘ㄹ’의 끝이 길었다.", "ㅊ, 그다음은 ㅋ.", "ㅋㅋㅋ"])(
    "leaves a letter that stands as a word of its own: %s (#391)",
    (text) => {
      expect(findBrokenHangulSpans(text)).toEqual([])
    }
  )
})

describe("findBrokenGlyphSpans", () => {
  it("joins lone jamo and rare syllables in text order", () => {
    expect(textsOf(findBrokenGlyphSpans("반쯜 열고 권을 집었ㅆ다"))).toEqual(["쯜", "ㅆ"])
  })
})
