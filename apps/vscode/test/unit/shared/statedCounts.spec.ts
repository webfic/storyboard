import { describe, expect, it, vi } from "vitest"

import { ReviseLoop, type ReviseRound } from '@storyboard/story-drafts';
import {
  describeStatedCountMismatch,
  findStatedCountMismatches,
  toStatedCountIssue
} from '../../../../../packages/story-drafts/src/pipeline/statedCounts';
import { answerNoReadableParagraphs } from '../../stubs/paragraphRevision';

describe("findStatedCountMismatches (#323)", () => {
  it("finds a reply that miscounts the characters of the line before it", () => {
    const body = "“……내일 봐.”\n\n“다섯 자네. 통과.”"

    expect(findStatedCountMismatches(body)).toEqual([
      { claim: body, quoted: "……내일 봐.", unit: "characters", stated: 5, actual: 3 }
    ])
  })

  it("counts letters, digits and Latin letters but not spaces or punctuation", () => {
    expect(findStatedCountMismatches("“……5분만.”\n\n“세 글자. 통과.”")).toEqual([])
    expect(findStatedCountMismatches("“OK, 가자!”\n\n“4글자네.”")).toEqual([])
  })

  it("finds narration that miscounts the line it follows", () => {
    const mismatches = findStatedCountMismatches("“그만 뒤집어.” 네 글자였다. 나는 웃었다.")

    expect(mismatches.map((mismatch) => [mismatch.stated, mismatch.actual])).toEqual([[4, 5]])
  })

  it("reads native numerals past ten", () => {
    const body = "“오늘은 여기까지만, 알았지.”\n\n“열한 자. 통과.”"

    expect(findStatedCountMismatches(body)).toEqual([])
    expect(findStatedCountMismatches(body.replace("열한", "열두"))[0]?.stated).toBe(12)
  })

  it("leaves a rule about characters alone when it is not a count", () => {
    expect(findStatedCountMismatches("“내일 봐요.”\n\n“열 자 이내로 말해라.”")).toEqual([])
  })

  it("does not pair a reply with a line beyond a scene break", () => {
    expect(findStatedCountMismatches("“내일 봐.”\n\n---\n\n“다섯 자네.”")).toEqual([])
  })

  it("finds narration that miscounts how often a word came in the line before it", () => {
    const mismatches = findStatedCountMismatches(
      "“일단 오늘은 쉬고, 일단 내일 보자.”\n\n‘일단’이 한 문장에 세 번 나왔다."
    )

    expect(mismatches).toEqual([
      expect.objectContaining({ unit: "occurrences", stated: 3, actual: 2, claim: "‘일단’이 한 문장에 세 번" })
    ])
  })

  it("accepts an occurrence count that holds over the nearby lines together", () => {
    const body = "“일단 쉬자.”\n\n“일단 먹고, 일단 자.”\n\n‘일단’을 세 번 들었다."

    expect(findStatedCountMismatches(body)).toEqual([])
  })

  it("leaves a single time and a time more alone", () => {
    expect(findStatedCountMismatches("“일단 쉬자.”\n\n‘일단’을 한 번 더 되뇌었다.")).toEqual([])
    expect(findStatedCountMismatches("“일단 쉬자.”\n\n‘일단’을 두 번 더 되뇌었다.")).toEqual([])
  })

  it("describes the mismatch and turns it into a blocking finding at the claim", () => {
    const [mismatch] = findStatedCountMismatches("“내일 봐.”\n\n“다섯 자네.”")

    expect(describeStatedCountMismatch(mismatch!)).toBe(
      '본문이 "내일 봐."를 5자라고 셉니다. 띄어쓰기·문장부호를 빼고 세면 3자입니다'
    )
    expect(toStatedCountIssue(mismatch!)).toEqual({
      original: "“내일 봐.”\n\n“다섯 자네.”",
      reason: expect.stringContaining("셈하는 말을 실제 수에 맞춰"),
      severity: "high"
    })
  })
})

describe("ReviseLoop and stated counts (#323)", () => {
  const body = ["아침 식탁에서 은하가 기지개를 켰다.", "---", "", "“내일 봐.”", "", "“다섯 자네. 통과.”"].join("\n")
  const loopContext = {
    format: "novel",
    intent: "",
    beats: [],
    factLines: [],
    castProfileLines: [],
    characterNames: [],
    characterCards: [],
    styleConstraints: [],
    qualityCriteria: [],
    styleDirective: undefined,
    characters: []
  } as never

  it("sends a miscount to the rewrite of its section as a blocking contradiction", async () => {
    const aiService = {
      checkContinuity: vi.fn().mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft: vi.fn(async (input: { body: string }) => ({
        text: input.body.replace("다섯 자네", "세 자네"),
        isTruncated: false
      }))
    } as never
    const rounds: ReviseRound[] = []

    const result = await new ReviseLoop({
      aiService,
      registry: { getTaskProvider: () => "mock" } as never,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      onRound: (round): void => void rounds.push(round)
    }).run()

    const reviseDraft = (aiService as { reviseDraft: { mock: { calls: [{ body: string; instructions: string[] }][] } } }).reviseDraft
    expect(reviseDraft.mock.calls).toHaveLength(1)
    expect(reviseDraft.mock.calls[0]?.[0].body).toContain("다섯 자네")
    expect(reviseDraft.mock.calls[0]?.[0].instructions.join("\n")).toContain("5자라고 셉니다")
    expect(rounds[0]?.blocking).toBe(1)
    expect(rounds[0]?.consistencyIssues).toHaveLength(1)
    expect(result.body).toContain("세 자네")
    expect(findStatedCountMismatches(result.body)).toEqual([])
  })
})
