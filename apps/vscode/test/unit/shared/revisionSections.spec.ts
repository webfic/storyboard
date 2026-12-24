import { describe, expect, it, vi, type Mock } from "vitest"

import {
  AiProviderError,
  type ContinuityIssueLike,
  type DraftCritiqueIssue,
  type ParagraphRewrite,
} from '@storyboard/story-contracts';
import { describeReviseRound, ReviseLoop, type ReviseLoopResult, type ReviseRound } from '@storyboard/story-drafts';
import { copiesNeighbourSeam, extractSectionSeams, joinDraftSections, locateQuoteSection, locateQuoteSections, replaceSectionText, splitDraftSections } from '../../../../../packages/story-drafts/src/pipeline/revisionSections';
import { planSectionRevisions } from '../../../../../packages/story-drafts/src/pipeline/reviseLoop';
import { findNarratorPhraseOveruse, listNarratorVoicePhrases } from '../../../../../packages/story-drafts/src/pipeline/narratorPhrases';
import { answerNoReadableParagraphs } from '../../stubs/paragraphRevision';
import { RunningCalls } from '../../stubs/runningCalls';

const body = [
  "아침 식탁에서 만재는 백과사전을 펼쳤다. 엄마가 손뼉을 짝 쳤다.",
  "---",
  "",
  "교문을 나서자 은하가 기다리고 있었다.",
  "---",
  "",
  "옥상에는 바베큐 연기가 자욱했다."
].join("\n")

describe("splitDraftSections", () => {
  it("splits on scene breaks and joins back byte for byte", () => {
    const split = splitDraftSections(body)

    expect(split.sections).toHaveLength(3)
    expect(joinDraftSections(split)).toBe(body)
  })

  it("cuts a long section at paragraph breaks into even parts and joins back byte for byte (#213)", () => {
    const paragraph: string = `${"가".repeat(98)}\n\n`
    const longScene: string = paragraph.repeat(25)
    const longBody: string = `${longScene}\n---\n\n짧은 장면.`

    const split = splitDraftSections(longBody, { maxSectionChars: 1000 })

    expect(split.sections).toHaveLength(4)
    expect(split.sections.slice(0, 3).every((part) => part.length <= 1000 && part.endsWith("\n\n"))).toBe(true)
    expect(split.sections[3]).toBe("\n짧은 장면.")
    expect(joinDraftSections(split)).toBe(longBody)
  })

  it("leaves a section with no line break whole", () => {
    const split = splitDraftSections("가".repeat(50), { maxSectionChars: 10 })

    expect(split.sections).toHaveLength(1)
  })

  it("keeps the blank lines around a rewritten section", () => {
    expect(replaceSectionText("\n원문\n", "  새 문장  ")).toBe("\n새 문장\n")
  })
})

describe("extractSectionSeams (#266)", () => {
  const sections: readonly string[] = ["\n첫 문단.\n둘째 문단.\n", "\n가운데.\n", "\n셋째 앞.\n셋째 뒤.\n"]

  it("gives a middle section the whole of neighbours shorter than the seam", () => {
    expect(extractSectionSeams(sections, 1, 100)).toEqual({
      precedingText: "첫 문단.\n둘째 문단.",
      followingText: "셋째 앞.\n셋째 뒤."
    })
  })

  it("gives the first section no preceding text and the last no following text", () => {
    expect(extractSectionSeams(sections, 0, 100)).toEqual({ followingText: "가운데." })
    expect(extractSectionSeams(sections, 2, 100)).toEqual({ precedingText: "가운데." })
  })

  it("cuts a longer neighbour at a line break inside the seam", () => {
    const previous: string = `${"가".repeat(50)}\n${"나".repeat(20)}`
    const next: string = `${"다".repeat(20)}\n${"라".repeat(50)}`

    expect(extractSectionSeams([previous, "본문", next], 1, 30)).toEqual({
      precedingText: "나".repeat(20),
      followingText: "다".repeat(20)
    })
  })

  it("cuts a longer neighbour with no line break at the seam length", () => {
    expect(extractSectionSeams(["가".repeat(50), "본문", "나".repeat(50)], 1, 10)).toEqual({
      precedingText: "가".repeat(10),
      followingText: "나".repeat(10)
    })
  })

  it("gives no seams when the seam length is zero", () => {
    expect(extractSectionSeams(sections, 1, 0)).toEqual({})
  })
})

describe("copiesNeighbourSeam (#266)", () => {
  const preceding: string = "옥상에는 바베큐 연기가 자욱했다. 성재가 집게를 내밀었다."
  const following: string = "성재의 턱이 멎었다. 입안의 쌈이 반쯤 씹힌 채로였다. 양쪽을 번갈아 보았다."
  const ownText: string = "나는 말없이 갈비를 뒤집었다. 지글 소리가 크게 들렸다. 무시도 엄연한 전술이다."

  it("finds the following seam carried on at the end, lightly reworded", () => {
    const carriedOn: string = `${ownText}\n\n성재의 턱이 멎었다. 입안의 쌈이 반쯤 씹힌 채였다. 양쪽을 번갈아 보았다.`

    expect(copiesNeighbourSeam(carriedOn, { followingText: following })).toBe(true)
  })

  it("finds the preceding seam repeated at the start", () => {
    expect(copiesNeighbourSeam(`${preceding}\n\n${ownText}`, { precedingText: preceding })).toBe(true)
  })

  it("passes a rewrite that only reads its seams", () => {
    expect(copiesNeighbourSeam(ownText, { precedingText: preceding, followingText: following })).toBe(false)
  })

  it("passes any text when there are no seams", () => {
    expect(copiesNeighbourSeam(`${preceding}${following}`, {})).toBe(false)
  })
})

describe("locateQuoteSection", () => {
  const { sections } = splitDraftSections(body)

  it("finds a verbatim quote", () => {
    expect(locateQuoteSection(sections, "은하가 기다리고")).toBe(1)
  })

  it("ignores spacing and punctuation the model added", () => {
    expect(locateQuoteSection(sections, "“바베큐  연기가, 자욱했다”")).toBe(2)
  })

  it("places a paraphrased quote by its shared runs", () => {
    expect(locateQuoteSection(sections, "엄마가 손뼉을 짝짝 쳤고")).toBe(0)
  })

  it("uses the longest fragment of an elided quote", () => {
    expect(locateQuoteSection(sections, "교문을…은하가 기다리고 있었다")).toBe(1)
  })

  it("places nothing without a quote", () => {
    expect(locateQuoteSection(sections, "")).toBeUndefined()
    expect(locateQuoteSection(sections, undefined)).toBeUndefined()
  })
})

describe("planSectionRevisions", () => {
  const continuity: ContinuityIssueLike = {
    original: "교문을 나서자",
    reason: "아직 아침이다",
    severity: "high"
  }
  const unquoted: DraftCritiqueIssue = { category: "purpose", severity: "high", comment: "목적이 흐리다" }

  it("plans only the sections an issue quotes", () => {
    const plans = planSectionRevisions(body, [continuity], [], [])

    expect(plans.map((plan) => plan.section)).toEqual([1])
    expect(plans[0]?.instructions.join("\n")).toContain("아직 아침이다")
  })

  it("sends an issue that quotes nothing to every section", () => {
    const plans = planSectionRevisions(body, [continuity], [unquoted], [])

    expect(plans.map((plan) => plan.section)).toEqual([0, 1, 2])
    expect(plans[1]?.instructions.join("\n")).toContain("아직 아침이다")
    expect(plans[0]?.instructions.join("\n")).not.toContain("아직 아침이다")
  })
})

describe("scene-wide repetition (#319)", () => {
  const aside = "(그게 인생이지)"
  const repeated = [
    `아침 식탁에서 만재는 백과사전을 펼쳤다.${aside}`,
    "---",
    "",
    "교문을 나서자 은하가 기다리고 있었다.",
    "---",
    "",
    `옥상에는 바베큐 연기가 자욱했다.${aside}`
  ].join("\n")

  it("finds every section that holds a quote", () => {
    const { sections } = splitDraftSections(repeated)

    expect(locateQuoteSections(sections, aside)).toEqual([0, 2])
    expect(locateQuoteSections(sections, "은하가 기다리고")).toEqual([1])
    expect(locateQuoteSections(sections, "")).toEqual([])
  })

  it("sends a repetition finding to every section that holds its excerpt", () => {
    const finding: DraftCritiqueIssue = { category: "repetition", severity: "low", excerpt: aside, comment: "거의 모든 문단에 붙는다" }

    expect(planSectionRevisions(repeated, [], [finding], []).map((plan) => plan.section)).toEqual([0, 2])
  })

  it("still sends any other finding to the first section that holds its excerpt", () => {
    const finding: DraftCritiqueIssue = { category: "voice", severity: "low", excerpt: aside, comment: "말투가 어긋난다" }

    expect(planSectionRevisions(repeated, [], [finding], []).map((plan) => plan.section)).toEqual([0])
  })

  it("reads the quoted phrases of the narrator's voice lines", () => {
    expect(
      listNarratorVoicePhrases([
        `격언이 떠오르면 끝에 "${aside}"를 붙인다.`,
        "‘그러니까’로 문장을 시작하곤 한다. \"그러니까\"",
        "따옴표 없는 줄"
      ])
    ).toEqual([aside, "그러니까"])
  })

  it("counts a voice phrase against the scene limit", () => {
    const voice: string[] = [`끝에 "${aside}"를 붙인다.`]

    expect(findNarratorPhraseOveruse({ body: repeated, voice, limit: 2 })).toEqual([])
    expect(findNarratorPhraseOveruse({ body: repeated, voice, limit: 1 })).toEqual([{ phrase: aside, count: 2, limit: 1 }])
  })

  it("counts a phrase that starts with Hangul only at a word start", () => {
    const voice: string[] = ["\"그러니까\"로 시작한다."]

    expect(findNarratorPhraseOveruse({ body: "그러니까 왔다. 아그러니까 갔다. 그러니까 끝.", voice, limit: 1 })).toEqual([
      { phrase: "그러니까", count: 2, limit: 1 }
    ])
  })

  it("rewrites the sections that carry an overused narrator phrase even when the critique finds nothing", async () => {
    const reviseDraft = vi.fn(async (input: { body: string }) => ({ text: input.body.replace(aside, "") + " 고쳤다.", isTruncated: false }))
    const aiService = {
      checkContinuity: vi.fn().mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft
    } as never
    const rounds: ReviseRound[] = []

    const result = await new ReviseLoop({
      aiService,
      registry: { getTaskProvider: () => "mock" } as never,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext: {
        format: "novel",
        intent: "",
        beats: [],
        factLines: [],
        castProfileLines: [],
        characterNames: [],
        characterCards: [],
        styleConstraints: [],
        qualityCriteria: [],
        styleDirective: { narration: { voice: [`끝에 "${aside}"를 붙인다.`] } },
        characters: []
      } as never,
      body: repeated,
      maxIterations: 2,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      narratorPhraseSceneLimit: 1,
      onRound: (round): void => void rounds.push(round)
    }).run()

    expect(rounds[0]?.critiqueIssues).toEqual([expect.objectContaining({ category: "repetition", severity: "high", excerpt: aside })])
    expect(rounds[0]?.rewrite?.plannedSections).toEqual([0, 2])
    expect(result.passed).toBe(true)
    expect(result.body).not.toContain(aside)
  })
})

describe("ReviseLoop by section", () => {
  const registry = { getTaskProvider: () => "mock" } as never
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

  function serviceWith(reviseDraft: (input: { body: string }) => Promise<string>): never {
    const checkContinuity = vi
      .fn()
      .mockResolvedValueOnce([
        { original: "백과사전을 펼쳤다", reason: "모순 하나", severity: "high" },
        { original: "바베큐 연기가", reason: "모순 둘", severity: "high" }
      ])
      .mockResolvedValue([])

    return {
      checkContinuity,
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft: vi.fn(async (input: { body: string }) => ({ text: await reviseDraft(input), isTruncated: false }))
    } as never
  }

  it("rewrites only the quoted sections and leaves the rest untouched", async () => {
    const aiService = serviceWith(async ({ body: section }) => `${section} 고쳤다.`)

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 2,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    const sections = splitDraftSections(result.body).sections
    expect(result.revisionCount).toBe(1)
    expect(sections[0]).toContain("고쳤다.")
    expect(sections[1]).toBe(splitDraftSections(body).sections[1])
    expect(sections[2]).toContain("고쳤다.")
  })

  it("keeps a rejected section and lands the others", async () => {
    const aiService = serviceWith(async ({ body: section }) =>
      section.startsWith("아침") ? "짧" : `${section} 고쳤다.`
    )

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    const sections = splitDraftSections(result.body).sections
    expect(result.preservedOriginal).toBe(false)
    expect(sections[0]).toBe(splitDraftSections(body).sections[0])
    expect(sections[2]).toContain("고쳤다.")
  })

  it("reports each section judgement with both texts, and tags the call with its section and round", async () => {
    const aiService = serviceWith(async ({ body: section }) =>
      section.startsWith("아침") ? "짧" : `${section} 고쳤다.`
    )
    const judgements: { round: number; section: number; originalText: string; candidateText: string; rejectionReason?: string }[] = []

    await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      onSectionJudged: (judgement): void => void judgements.push(judgement)
    }).run()

    const reviseDraft = (aiService as { reviseDraft: { mock: { calls: [unknown, { traceTag?: unknown }][] } } }).reviseDraft
    expect(judgements.map((judgement) => [judgement.round, judgement.section, judgement.rejectionReason])).toEqual([
      [1, 0, "too-short"],
      [1, 2, undefined]
    ])
    expect(judgements[0]?.candidateText).toBe("짧")
    expect(judgements[1]?.candidateText).toBe(`${judgements[1]?.originalText} 고쳤다.`)
    expect(reviseDraft.mock.calls.map((call) => call[1].traceTag)).toEqual([
      { revisionSectionIndex: 1, attempt: 1 },
      { revisionSectionIndex: 3, attempt: 1 }
    ])
  })

  it("keeps the sections accepted before a provider timeout", async () => {
    const aiService = serviceWith(async ({ body: section }) => {
      if (section.startsWith("옥상")) {
        throw new AiProviderError("cli-timeout", "claude-code", "시간 초과")
      }
      return `${section} 고쳤다.`
    })

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 2,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    expect(result.failure).toMatchObject({ stage: "revise", kind: "timeout" })
    expect(result.revisionCount).toBe(1)
    expect(splitDraftSections(result.body).sections[0]).toContain("고쳤다.")
  })

  it("rejects a section rewrite that adds a scene break", async () => {
    const aiService = serviceWith(async ({ body: section }) => `${section}\n---\n덧붙임`)

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    expect(result.body).toBe(body)
    expect(result.rejection?.reason).toBe("scene-breaks-changed")
  })

  it("rewrites a long scene part by part (#213)", async () => {
    const longBody: string = `${"백과사전을 펼쳤다. ".repeat(9)}\n\n`.repeat(6).trimEnd()
    const reviseDraft = vi.fn(async (input: { body: string }) => ({ text: `${input.body} 고쳤다.`, isTruncated: false }))
    const aiService = {
      checkContinuity: vi
        .fn()
        .mockResolvedValueOnce([{ original: "", reason: "전반의 모순", severity: "high" }])
        .mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft
    } as never

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body: longBody,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      sectionMaxChars: 250
    }).run()

    expect(reviseDraft).toHaveBeenCalledTimes(3)
    expect(reviseDraft.mock.calls.every(([input]) => input.body.length <= 250)).toBe(true)
    expect(result.body.match(/고쳤다\./g)).toHaveLength(3)
    expect(result.body.split("\n\n")).toHaveLength(6)
  })

  it("goes on to the other sections when one answer is lost at the output limit (#213)", async () => {
    const aiService = serviceWith(async ({ body: section }) => {
      if (section.startsWith("아침")) {
        throw new AiProviderError("output-limit", "claude", "출력 한도")
      }
      return `${section} 고쳤다.`
    })

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    const sections = splitDraftSections(result.body).sections
    expect(result.failure).toBeUndefined()
    expect(result.revisionCount).toBe(1)
    expect(sections[0]).toBe(splitDraftSections(body).sections[0])
    expect(sections[2]).toContain("고쳤다.")
    expect(result.rounds[0]?.rewrite?.rejectedSections).toEqual([
      expect.objectContaining({ section: 0, reason: "truncated", candidateLength: 0 })
    ])
  })
})

describe("ReviseLoop and address terms not yet given (#253)", () => {
  const registry = { getTaskProvider: () => "mock" } as never
  const nicknameBody = [
    "교문 앞에서 만재가 손을 흔들며 은하야, 하고 불렀다.",
    "---",
    "",
    "운동장을 가로지르는 동안 둘은 말이 없었다.",
    "---",
    "",
    "옥상에서 만재가 처음으로 별똥이라고 불렀다."
  ].join("\n")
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
    characters: [],
    coinedAddressTerms: ["별똥이"]
  } as never

  function serviceFlagging(original: string, rewrite: (section: string) => string): never {
    return {
      checkContinuity: vi
        .fn()
        .mockResolvedValueOnce([{ original, reason: "설정상 별명으로만 부른다", severity: "high" }])
        .mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft: vi.fn(async (input: { body: string }) => ({ text: rewrite(input.body), isTruncated: false }))
    } as never
  }

  function runLoop(aiService: never): Promise<ReviseLoopResult> {
    return new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body: nicknameBody,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()
  }

  it("rejects a rewrite that uses a nickname before the place the draft first gives it", async () => {
    const aiService = serviceFlagging("은하야", (section) => section.replace("은하야", "별똥이야"))

    const result = await runLoop(aiService)

    expect(result.body).toBe(nicknameBody)
    expect(result.rounds[0]?.rewrite?.rejectedSections).toEqual([
      expect.objectContaining({ section: 0, reason: "early-address" })
    ])
  })

  it("tells the rewrite which nickname the section must not use yet", async () => {
    const aiService = serviceFlagging("은하야", (section) => `${section} 고쳤다.`)

    const result = await runLoop(aiService)

    const reviseDraft = (aiService as { reviseDraft: { mock: { calls: [{ instructions: string[] }][] } } }).reviseDraft
    expect(reviseDraft.mock.calls[0]?.[0].instructions.at(-1)).toContain("«별똥이»")
    expect(splitDraftSections(result.body).sections[0]).toContain("고쳤다.")
  })

  it("lets a rewrite keep the nickname in the section that gives it", async () => {
    const aiService = serviceFlagging("별똥이라고", (section) => `${section} 별똥이는 웃었다.`)

    const result = await runLoop(aiService)

    const reviseDraft = (aiService as { reviseDraft: { mock: { calls: [{ instructions: string[] }][] } } }).reviseDraft
    expect(reviseDraft.mock.calls[0]?.[0].instructions.join("\n")).not.toContain("«별똥이»")
    expect(splitDraftSections(result.body).sections[2]).toContain("별똥이는 웃었다.")
  })

  it("tells the continuity check that the name before the nickname is not a contradiction", async () => {
    const aiService = serviceFlagging("은하야", (section) => `${section} 고쳤다.`)

    await runLoop(aiService)

    const checkContinuity = (aiService as { checkContinuity: { mock: { calls: [string, string[]][] } } }).checkContinuity
    expect(checkContinuity.mock.calls[0]?.[1].at(-1)).toContain("«별똥이»")
  })
})

describe("ReviseLoop and contradictions inside the draft (#260)", () => {
  const registry = { getTaskProvider: () => "mock" } as never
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

  it("sends a contradiction the consistency check finds to the rewrite and reports it in the round", async () => {
    const aiService = {
      checkContinuity: vi.fn().mockResolvedValue([]),
      checkConsistency: vi
        .fn()
        .mockResolvedValueOnce([
          { original: "바베큐 연기가", reason: "«교문을 나서자»와 함께 참일 수 없다", severity: "high" }
        ])
        .mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft: vi.fn(async (input: { body: string }) => ({ text: `${input.body} 고쳤다.`, isTruncated: false }))
    } as never
    const rounds: ReviseRound[] = []

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      onRound: (round): void => void rounds.push(round)
    }).run()

    const reviseDraft = (aiService as { reviseDraft: { mock: { calls: [{ instructions: string[] }][] } } }).reviseDraft
    expect(reviseDraft.mock.calls).toHaveLength(1)
    expect(reviseDraft.mock.calls[0]?.[0].instructions.join("\n")).toContain("본문 안의 모순")
    expect(splitDraftSections(result.body).sections[2]).toContain("고쳤다.")
    expect(rounds[0]?.consistencyIssues).toHaveLength(1)
    expect(rounds[0]?.blocking).toBe(1)
    expect(describeReviseRound(rounds[0] as ReviseRound)).toContain("내부 모순 1건(높음 1)")
    expect(result.passed).toBe(true)
  })
})

describe("ReviseLoop and the outcomes the beats fix (#266)", () => {
  const registry = { getTaskProvider: () => "mock" } as never
  const beats: readonly string[] = ["만재가 백과사전을 펼친다", "은하와 옥상에서 화해하고 분위기가 풀린다"]
  const loopContext = {
    format: "novel",
    intent: "",
    beats,
    factLines: [],
    castProfileLines: [],
    characterNames: [],
    characterCards: [],
    styleConstraints: [],
    qualityCriteria: [],
    styleDirective: undefined,
    characters: []
  } as never

  function serviceFlaggingEverySection(): never {
    return {
      checkContinuity: vi
        .fn()
        .mockResolvedValueOnce([
          { original: "백과사전을 펼쳤다", reason: "모순 하나", severity: "high" },
          { original: "교문을 나서자", reason: "모순 둘", severity: "high" },
          { original: "바베큐 연기가", reason: "모순 셋", severity: "high" }
        ])
        .mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft: vi.fn(async (input: { body: string }) => ({ text: `${input.body} 고쳤다.`, isTruncated: false }))
    } as never
  }

  it("hands the beats to every critique and every section rewrite", async () => {
    const aiService = serviceFlaggingEverySection()

    await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    const service = aiService as {
      critiqueDraft: { mock: { calls: [{ beats?: readonly string[] }][] } }
      reviseDraft: { mock: { calls: [{ beats?: readonly string[] }][] } }
    }
    expect(service.critiqueDraft.mock.calls.map((call) => call[0].beats)).toEqual([beats, beats])
    expect(service.reviseDraft.mock.calls.map((call) => call[0].beats)).toEqual([beats, beats, beats])
  })

  it("rewrites the first section alone, then the rest together, neighbours included (#374)", async () => {
    const running = new RunningCalls()
    const names: readonly string[] = ["하나", "둘", "셋", "넷", "다섯", "여섯", "일곱"]
    const flagged: readonly string[] = ["하나", "셋", "넷", "여섯", "일곱"]
    const sevenSections: string = names.map((name) => `${name} 구간의 글이 여기에 있다.`).join("\n---\n\n")
    const steps: string[] = []
    const reviseDraft = vi.fn(async (input: { body: string; precedingText?: string }) => {
      const name: string = input.body.split(" ")[0] ?? ""
      steps.push(`${name} 시작`)
      await running.waitFor(name === "셋" ? 12 : 3)
      steps.push(`${name} 끝`)
      return { text: `${input.body} 고쳤다.`, isTruncated: false }
    })
    const aiService = {
      checkContinuity: vi
        .fn()
        .mockResolvedValueOnce(
          flagged.map((name) => ({ original: `${name} 구간의 글이 여기에`, reason: "모순", severity: "high" }))
        )
        .mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: answerNoReadableParagraphs,
      reviseDraft
    } as never

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body: sevenSections,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    expect(steps.slice(0, 6)).toEqual(["하나 시작", "하나 끝", "셋 시작", "넷 시작", "여섯 시작", "일곱 시작"])
    expect(running.maximumCount).toBe(4)
    expect(result.rounds[0]?.rewrite?.acceptedSections).toEqual([0, 2, 3, 5, 6])
    expect(result.body.match(/고쳤다\./g)).toHaveLength(5)
  })

  it("shows each rewrite its neighbours as they stood before the round", async () => {
    const aiService = serviceFlaggingEverySection()
    const [first, second, third] = splitDraftSections(body).sections.map((section) => section.trim())

    await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    const reviseDraft = (aiService as {
      reviseDraft: { mock: { calls: [{ precedingText?: string; followingText?: string }][] } }
    }).reviseDraft
    expect(reviseDraft.mock.calls.map((call) => [call[0].precedingText, call[0].followingText])).toEqual([
      [undefined, second],
      [first, third],
      [second, undefined]
    ])
  })

  it("gives no seams when the scene has no beats", async () => {
    const aiService = serviceFlaggingEverySection()

    await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext: { ...(loopContext as object), beats: [] } as never,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    const reviseDraft = (aiService as {
      reviseDraft: { mock: { calls: [{ precedingText?: string; followingText?: string }][] } }
    }).reviseDraft
    expect(reviseDraft.mock.calls).toHaveLength(3)
    expect(reviseDraft.mock.calls.map((call) => [call[0].precedingText, call[0].followingText])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
      [undefined, undefined]
    ])
  })

  it("rejects a rewrite that carries the following seam on into its answer", async () => {
    const aiService = serviceFlaggingEverySection()
    ;(aiService as { reviseDraft: unknown }).reviseDraft = vi.fn(
      async (input: { body: string; followingText?: string }) => ({
        text: input.body.startsWith("교문") ? `${input.body} 고쳤다.\n\n${input.followingText}` : `${input.body} 고쳤다.`,
        isTruncated: false
      })
    )
    const rounds: ReviseRound[] = []

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      onRound: (round): void => void rounds.push(round)
    }).run()

    expect(splitDraftSections(result.body).sections[1]).toBe(splitDraftSections(body).sections[1])
    expect(rounds[0]?.rewrite?.rejectedSections).toEqual([expect.objectContaining({ section: 1, reason: "neighbour-copied" })])
    expect(describeReviseRound(rounds[0] as ReviseRound)).toContain("2구간 이웃 구간 복사")
  })

  it("keeps a rewrite whose original already held the neighbour's text", async () => {
    const third: string = "옥상에는 바베큐 연기가 자욱했다."
    const repeatingBody: string = body.replace("교문을 나서자 은하가 기다리고 있었다.", `교문을 나서자 은하가 기다리고 있었다. ${third}`)
    const aiService = serviceFlaggingEverySection()

    const result = await new ReviseLoop({
      aiService,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body: repeatingBody,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()

    expect(splitDraftSections(result.body).sections[1]).toContain(`${third} 고쳤다.`)
    expect(result.rounds[0]?.rewrite?.rejectedSections).toEqual([])
  })
})

describe("ReviseLoop by paragraph", () => {
  const registry = { getTaskProvider: () => "mock" } as never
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
  const lighthouse: string = [
    "엘리아가 등대 문을 열었다.",
    "“누구 계세요?”\n“없어요.”",
    "준이 종을 한 번 울렸다."
  ].join("\n\n")
  const harbour: string = "항구에는 안개가 자욱했다.\n\n준이 등불을 들어 올렸다."
  const twoSections: string = `${lighthouse}\n---\n\n${harbour}`

  interface RevisionService {
    readonly checkContinuity: Mock
    readonly checkConsistency: Mock
    readonly critiqueDraft: Mock
    readonly reviseDraftParagraphs: Mock
    readonly reviseDraft: Mock
  }

  function createService(answerParagraphs: () => Promise<ParagraphRewrite[] | undefined>): RevisionService {
    return {
      checkContinuity: vi
        .fn()
        .mockResolvedValueOnce([{ original: "등대 문을 열었다", reason: "모순 하나", severity: "high" }])
        .mockResolvedValue([]),
      checkConsistency: vi.fn().mockResolvedValue([]),
      critiqueDraft: vi.fn().mockResolvedValue([]),
      reviseDraftParagraphs: vi.fn(answerParagraphs),
      reviseDraft: vi.fn(async (input: { body: string }) => ({ text: `${input.body} 통째로 고쳤다.`, isTruncated: false }))
    }
  }

  function runLoop(aiService: RevisionService): Promise<ReviseLoopResult> {
    return new ReviseLoop({
      aiService: aiService as never,
      registry,
      attribution: { primary: { kind: "scene", id: "01" } },
      loopContext,
      body: twoSections,
      maxIterations: 1,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50
    }).run()
  }

  it("changes only the paragraphs the answer names and does not ask for the whole section", async () => {
    const aiService = createService(async () => [{ paragraph: 3, text: "준이 종을 세 번 울렸다." }])

    const result = await runLoop(aiService)

    expect(result.body).toBe(twoSections.replace("준이 종을 한 번 울렸다.", "준이 종을 세 번 울렸다."))
    expect(result.rounds[0]?.rewrite?.acceptedSections).toEqual([0])
    expect(aiService.reviseDraft).not.toHaveBeenCalled()
    expect(aiService.reviseDraftParagraphs).toHaveBeenCalledTimes(1)
    expect(aiService.reviseDraftParagraphs.mock.calls[0]?.[0]).toMatchObject({
      numberedParagraphs: "[1] 엘리아가 등대 문을 열었다.\n\n[2] “누구 계세요?”\n“없어요.”\n\n[3] 준이 종을 한 번 울렸다.",
      paragraphCount: 3
    })
  })

  it("asks for the whole section when the paragraph answer cannot be read", async () => {
    const aiService = createService(async () => undefined)

    const result = await runLoop(aiService)

    expect(aiService.reviseDraft).toHaveBeenCalledTimes(1)
    expect(aiService.reviseDraft.mock.calls[0]?.[0].body).toBe(lighthouse)
    expect(result.body).toBe(`${lighthouse} 통째로 고쳤다.\n---\n\n${harbour}`)
  })

  it("asks for the whole section when the paragraph answer is lost at the output limit", async () => {
    const aiService = createService(async () => {
      throw new AiProviderError("output-limit", "claude", "출력 한도")
    })

    const result = await runLoop(aiService)

    expect(aiService.reviseDraft).toHaveBeenCalledTimes(1)
    expect(result.failure).toBeUndefined()
    expect(result.body).toContain("통째로 고쳤다.")
  })

  it("stops on any other failure of the paragraph answer without asking for the whole section", async () => {
    const aiService = createService(async () => {
      throw new AiProviderError("cli-timeout", "claude", "시간 초과")
    })

    const result = await runLoop(aiService)

    expect(aiService.reviseDraft).not.toHaveBeenCalled()
    expect(result.failure).toMatchObject({ stage: "revise", kind: "timeout" })
    expect(result.body).toBe(twoSections)
  })

  it("does not check the draft again when the answer changes no paragraph", async () => {
    const aiService = createService(async () => [])

    const result = await runLoop(aiService)

    expect(aiService.reviseDraft).not.toHaveBeenCalled()
    expect(aiService.checkContinuity).toHaveBeenCalledTimes(1)
    expect(result.body).toBe(twoSections)
    expect(result.passed).toBe(false)
    expect(result.revisionCount).toBe(0)
    expect(result.preservedOriginal).toBe(false)
    expect(result.rounds[0]?.rewrite).toEqual({ plannedSections: [0], acceptedSections: [], rejectedSections: [] })
  })

  it("keeps the section when a rewritten paragraph brings in broken Hangul", async () => {
    const aiService = createService(async () => [{ paragraph: 3, text: "준이 종을 한 번 울렸ㅆ다." }])

    const result = await runLoop(aiService)

    expect(result.body).toBe(twoSections)
    expect(result.rounds[0]?.rewrite?.rejectedSections).toEqual([
      expect.objectContaining({ section: 0, reason: "broken-hangul" })
    ])
  })
})
