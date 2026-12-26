import { describe, expect, it } from "vitest"

import { AiProviderError, coerceParagraphRewrites, type ParagraphRewrite } from "@storyboard/story-contracts"
import { splitDraftParagraphs } from "../../../../../../packages/story-drafts/src/pipeline/beatLocations"
import {
  applyParagraphRewrites,
  insertParagraphs,
  type NumberedParagraphs,
  rewriteParagraphs
} from "../../../../../../packages/story-drafts/src/pipeline/paragraphRewrites"

describe("coerceParagraphRewrites", () => {
  it("reads the numbers and texts of a list wrapped in other words", () => {
    const answer: string = '고친 문단입니다.\n```json\n[{"n":2,"text":"  둘째 문단. "},{"n":5,"text":"앞.\\n\\n뒤."}]\n```'

    expect(coerceParagraphRewrites(answer, 5)).toEqual([
      { paragraph: 2, text: "둘째 문단." },
      { paragraph: 5, text: "앞.\n\n뒤." }
    ])
  })

  it("reads an empty list as nothing to change", () => {
    expect(coerceParagraphRewrites("[]", 5)).toEqual([])
  })

  it("keeps the first of two answers for one paragraph and drops numbers the section does not have", () => {
    const answer: string = '[{"n":1,"text":"처음"},{"n":1,"text":"다시"},{"n":9,"text":"없는 문단"},{"n":0,"text":"영"}]'

    expect(coerceParagraphRewrites(answer, 3)).toEqual([{ paragraph: 1, text: "처음" }])
  })

  it("takes off the paragraph's own number when the text repeats it", () => {
    expect(coerceParagraphRewrites('[{"n":2,"text":"[2] 둘째 문단."}]', 3)).toEqual([{ paragraph: 2, text: "둘째 문단." }])
    expect(coerceParagraphRewrites('[{"n":2,"text":"[3] 숫자로 시작한 글."}]', 3)).toEqual([
      { paragraph: 2, text: "[3] 숫자로 시작한 글." }
    ])
  })

  it.each([
    ["no list", "고친 본문 전체입니다."],
    ["a broken list", '[{"n":1,"text":"닫히지 않은'],
    ["a list that names no paragraph of the section", '[{"n":7,"text":"없는 문단"}]'],
    ["a list of another shape", '["첫 문단", "둘째 문단"]']
  ])("cannot read %s", (_, answer) => {
    expect(coerceParagraphRewrites(answer, 3)).toBeUndefined()
  })
})

describe("applyParagraphRewrites", () => {
  const text: string = "첫 문단.\n\n“둘째.”\n“대답.”\n\n\n셋째 문단."
  const apply = (rewrites: readonly ParagraphRewrite[]): string =>
    applyParagraphRewrites(text, splitDraftParagraphs(text), rewrites)

  it("leaves the text byte for byte when nothing is rewritten", () => {
    expect(apply([])).toBe(text)
  })

  it("puts each rewrite in its place and keeps the blank lines around it", () => {
    expect(apply([{ paragraph: 3, text: "셋째를 고침." }, { paragraph: 1, text: "첫째를 고침." }])).toBe(
      "첫째를 고침.\n\n“둘째.”\n“대답.”\n\n\n셋째를 고침."
    )
  })

  it("splits one paragraph into two", () => {
    expect(apply([{ paragraph: 1, text: "앞.\n\n뒤." }])).toBe("앞.\n\n뒤.\n\n“둘째.”\n“대답.”\n\n\n셋째 문단.")
  })

  it("takes a paragraph out with the gap after it", () => {
    expect(apply([{ paragraph: 2, text: "" }])).toBe("첫 문단.\n\n셋째 문단.")
    expect(apply([{ paragraph: 3, text: "" }]).trim()).toBe("첫 문단.\n\n“둘째.”\n“대답.”")
  })
})

describe("rewriteParagraphs", () => {
  const text: string = "첫 문단.\n\n---\n\n둘째 문단."

  it("numbers the paragraphs, leaves scene breaks out of the numbers and applies the answer", async () => {
    const asked: NumberedParagraphs[] = []
    const rewritten: string | undefined = await rewriteParagraphs(text, async (numbered) => {
      asked.push(numbered)
      return [{ paragraph: 2, text: "둘째를 고침." }]
    })

    expect(asked).toEqual([{ numberedParagraphs: "[1] 첫 문단.\n\n[2] 둘째 문단.", paragraphCount: 2 }])
    expect(rewritten).toBe("첫 문단.\n\n---\n\n둘째를 고침.")
  })

  it("gives no text when the answer cannot be read or is lost at the output limit", async () => {
    await expect(rewriteParagraphs(text, async () => undefined)).resolves.toBeUndefined()
    await expect(
      rewriteParagraphs(text, async () => {
        throw new AiProviderError("output-limit", "openai", "출력 한도")
      })
    ).resolves.toBeUndefined()
  })

  it("passes other failures on", async () => {
    await expect(
      rewriteParagraphs(text, async () => {
        throw new AiProviderError("request-timeout", "openai", "시간 초과")
      })
    ).rejects.toMatchObject({ code: "request-timeout" })
  })
})

describe("insertParagraphs", () => {
  const text = "첫 문단.\n\n둘째 문단.\n\n---\n\n셋째 문단.\n"
  const insert = (additions: readonly ParagraphRewrite[]): string =>
    insertParagraphs(text, splitDraftParagraphs(text), additions)

  it("puts each new paragraph after the numbered one and keeps the rest as it is", () => {
    expect(
      insert([
        { paragraph: 2, text: "새 문단 하나.\n\n새 문단 둘." },
        { paragraph: 1, text: "사이 문단." }
      ])
    ).toBe(
      "첫 문단.\n\n사이 문단.\n\n둘째 문단.\n\n새 문단 하나.\n\n새 문단 둘.\n\n---\n\n셋째 문단.\n"
    )
  })

  it("leaves the text alone when there is nothing to add", () => {
    expect(insert([])).toBe(text)
    expect(insert([{ paragraph: 1, text: "" }])).toBe(text)
  })
})
