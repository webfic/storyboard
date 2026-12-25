import { at } from '../../support/timedBeats';
import * as vscode from "vscode"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  AiProviderError,
  defaultCallLimits,
  type ContinuityIssueLike,
  type DraftCritiqueIssue,
} from "@storyboard/story-contracts";
import type { SceneFile } from "@storyboard/story-format";
import type { DraftRevisionAnswer } from "@storyboard/story-ai";
import { stubScenes } from "../../../stubs/scenes";
import { stubCards } from "../../../stubs/cards";
import { createSwitchedOffTraceRecorder } from "../../../stubs/traceRecorder";

const checkContinuityMock = vi.fn<[string?, (readonly string[])?, unknown?], Promise<ContinuityIssueLike[]>>()
const tellChronologyMock = vi.fn(async (): Promise<SceneChronologyReading> => ({ kind: "none" }))
const critiqueDraftMock = vi.fn(async (input: unknown): Promise<DraftCritiqueIssue[]> => {
  void input
  return []
})
const reviseDraftMock = vi.fn(async (input: unknown): Promise<string | DraftRevisionAnswer> => {
  void input
  return "인물은 창가에서 잠시 숨을 골랐다."
})
const writeDraftFileMock = vi.fn(async () => undefined)
const loggerInfoMock = vi.fn()
const fileWriteMock = vi.fn<[unknown, Uint8Array], Promise<undefined>>(async () => undefined)

vi.mock("../../../../../../packages/story-ai/src/services/AiService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../../../packages/story-ai/src/services/AiService")>()),
  StoryboardAiService: class {
    checkContinuity = (body: string, facts: readonly string[], options?: unknown): Promise<ContinuityIssueLike[]> =>
      checkContinuityMock(body, facts, options)
    checkConsistency = async (): Promise<ContinuityIssueLike[]> => []
    critiqueDraft = (input: unknown): Promise<DraftCritiqueIssue[]> => critiqueDraftMock(input)
    reviseDraftParagraphs = async (): Promise<undefined> => undefined
    reviseDraft = async (input: unknown): Promise<DraftRevisionAnswer> => {
      const answer: string | DraftRevisionAnswer = await reviseDraftMock(input)
      return typeof answer === "string" ? { text: answer, isTruncated: false } : answer
    }
  }
}))
vi.mock("@storyboard/story-format", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storyboard/story-format")>()),
  parseDraft: (): unknown => ({ format: "novel", body: "원본 본문" }),
  createDraft: (input: unknown): unknown => input,
  readDraftFile: async (): Promise<string> => "raw",
  writeDraftFile: (...args: unknown[]): unknown => writeDraftFileMock(...args),
  formatBibleFactLines: (): unknown[] => []
}))
import { AiGateway } from '@storyboard/story-ai';
import { DraftHistoryArchiver, RevisionPlanRecorder } from '@storyboard/story-drafts';
import { describeReviseOutcome, ReviseDraftUseCase, type ReviseDraftRequest, type ReviseDraftUseCaseDependencies, type ReviseDraftWorkflowResult } from '../../../../../../packages/story-app/src/drafts/reviseDraftUseCase';
import { StoryLedger } from '@storyboard/story-memory';
import type { SceneContextReader } from '../../../../../../packages/story-app/src/memory/sceneContextReader';
import type { SceneChronologyReading } from '../../../../../../packages/story-app/src/chronology/sceneChronologyTeller';
import { ProjectRepository } from '@storyboard/story-planning';
import { type IFileSystem } from '@storyboard/story-host';

const sceneContextWithOneHero: Pick<SceneContextReader, "build" | "buildNarrative"> = {
  build: async () =>
    ({
      scene: { body: "씬 의도" },
      characters: [
        {
          type: "character",
          id: "hero",
          name: "주인공",
          role: "main",
          voice: ["짧은 존댓말"]
        }
      ]
    }) as never,
  buildNarrative: async () => ({ bibleFacts: [] }) as never
}

interface ReviseDraftServices {
  readonly dependencies: ReviseDraftUseCaseDependencies
}

const blockingContinuity: ContinuityIssueLike = { original: "설정", reason: "모순", severity: "high" }
const lowContinuity: ContinuityIssueLike = { original: "설정", reason: "사소함", severity: "low" }
const highCritique: DraftCritiqueIssue = { category: "voice", severity: "high", comment: "보이스 문제" }

const sceneUnderRevision: SceneFile = {
  stem: "01-scene",
  order: 1,
  orderText: "01",
  slug: "scene",
  frontmatter: {},
  body: "씬 의도",
  card: {
    type: "scene",
    id: "01-scene",
    beats: [
      { text: "아침을 먹는다", place: "거실", time: at("아침"), cast: ["hero"] },
      { text: "하교한다", place: "교문 앞", time: at("방과 후") }
    ]
  }
}

function reviseDependencies(
  fileSystem: IFileSystem = { createDirectory: async () => undefined, writeFile: fileWriteMock, exists: async () => false } as never,
  sceneCache?: unknown
): ReviseDraftUseCaseDependencies {
  const scenes = stubScenes([sceneUnderRevision])
  const cards = stubCards()
  const traceRecorder = createSwitchedOffTraceRecorder()
  const providerRegistry = {
    getTaskProvider: () => "mock",
    getTaskAiConfig: () => ({ providerId: "mock", model: "mock-model" })
  } as never

  return {
    logger: { error: () => undefined, info: loggerInfoMock, warn: () => undefined } as never,
    fileSystem,
    configBridge: {
      getSceneGenerationTuning: () => ({}),
      getCallLimits: () => defaultCallLimits
    } as never,
    generator: "storyboard@0.0.0-test",
    project: new ProjectRepository(fileSystem),
    scenes,
    sceneContext: sceneContextWithOneHero as SceneContextReader,
    storyLedger: new StoryLedger({ scenes, cards }),
    sceneNarration: {} as never,
    aiGateway: new AiGateway({
      providerRegistry,
      usageSink: { record: async (): Promise<void> => undefined },
      logger: {} as never,
      traceRecorder,
      usageMeter: {} as never,
      usageLedger: {} as never,
      configBridge: {} as never,
      secretStore: {} as never
    }),
    providerRegistry,
    traceRecorder,
    sceneCache: sceneCache as never,
    revisionPlanRecorder: new RevisionPlanRecorder({ fileSystem, caches: {} as never }),
    draftHistoryArchiver: new DraftHistoryArchiver({
      scenes,
      fileSystem
    }),
    chronologyTeller: { tell: tellChronologyMock }
  }
}

function baseOptions(
  overrides: Partial<ReviseDraftRequest> = {}
): ReviseDraftServices & ReviseDraftRequest {
  return {
    dependencies: reviseDependencies(),
    workspaceUri: vscode.Uri.file("/ws/project"),
    paths: {
      workspaceRoot: vscode.Uri.file("/ws/project"),
      sceneDirectory: vscode.Uri.file("/ws/project/scene"),
      draftDirectory: vscode.Uri.file("/ws/project/draft"),
      manuscriptDirectory: vscode.Uri.file("/ws/project/manuscript"),
      characterDirectory: vscode.Uri.file("/ws/project/character"),
      backgroundDirectory: vscode.Uri.file("/ws/project/background"),
      bibleCanon: vscode.Uri.file("/ws/project/.storyboard/bible/canon.yaml"),
      projectJson: vscode.Uri.file("/ws/project/.storyboard/project.json"),
      revisionRoundsDirectory: vscode.Uri.file("/ws/project/.storyboard/cache/revisions")
    } as never,
    draftUri: vscode.Uri.file("/ws/project/draft/01-scene.md"),
    sceneStem: "01-scene",
    maxIterations: 2,
    maxCompressionPercent: 50,
    reviseScoreThreshold: 0,
    ...overrides
  }
}

async function runReviseDraftWorkflow(
  options: ReviseDraftServices & ReviseDraftRequest
): Promise<ReviseDraftWorkflowResult> {
  return await new ReviseDraftUseCase(options.dependencies).execute(options)
}

describe("ReviseDraftUseCase", () => {
  beforeEach(() => {
    checkContinuityMock.mockReset()
    critiqueDraftMock.mockReset()
    reviseDraftMock.mockClear()
    writeDraftFileMock.mockClear()
    loggerInfoMock.mockClear()
    fileWriteMock.mockClear()
    checkContinuityMock.mockResolvedValue([])
    critiqueDraftMock.mockResolvedValue([])
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("passes on the first check without revising when there are no blocking issues", async () => {
    const result = await runReviseDraftWorkflow(baseOptions())

    expect(result.passed).toBe(true)
    expect(result.revisionCount).toBe(0)
    expect(result.remainingBlocking).toBe(0)
    expect(reviseDraftMock).not.toHaveBeenCalled()
    expect(writeDraftFileMock).not.toHaveBeenCalled()
  })

  it("reviews against the scene coordinates the generation recorded", async () => {
    const sceneCacheRepository = {
      read: vi.fn(async () => ({ sceneCoordinates: ["1. 시각: 아침 / 장소: 거실 / 있는 사람: 주인공"] })),
      write: vi.fn(async () => undefined),
      ensureDirectory: vi.fn(async () => undefined)
    }
    const options = baseOptions()

    await runReviseDraftWorkflow({
      ...options,
      paths: { ...(options.paths as object), sceneCacheDirectory: vscode.Uri.file("/ws/project/.storyboard/cache/scenes") } as never,
      dependencies: reviseDependencies(
        { ...(options.dependencies.fileSystem as object), exists: async () => true } as never,
        sceneCacheRepository
      )
    })

    const facts = (critiqueDraftMock.mock.calls[0]?.[0] as { facts: readonly string[] }).facts
    expect(facts).toContain("장면 좌표 1. 시각: 아침 / 장소: 거실 / 있는 사람: 주인공")
  })

  it("reviews against the facts the skeleton fixed when the generation recorded them (#260)", async () => {
    const sceneCacheRepository = {
      read: vi.fn(async () => ({ skeletonFacts: ["주인공은 이 집에서 3년을 살았다"] })),
      write: vi.fn(async () => undefined),
      ensureDirectory: vi.fn(async () => undefined)
    }
    const options = baseOptions()

    await runReviseDraftWorkflow({
      ...options,
      paths: { ...(options.paths as object), sceneCacheDirectory: vscode.Uri.file("/ws/project/.storyboard/cache/scenes") } as never,
      dependencies: reviseDependencies(
        { ...(options.dependencies.fileSystem as object), exists: async () => true } as never,
        sceneCacheRepository
      )
    })

    const facts = (critiqueDraftMock.mock.calls[0]?.[0] as { facts: readonly string[] }).facts
    expect(facts).toContain("이 장면에서 정한 사실 — 주인공은 이 집에서 3년을 살았다")
  })

  it("falls back to the beat coordinates when no generation record exists", async () => {
    await runReviseDraftWorkflow(baseOptions())

    const facts = (critiqueDraftMock.mock.calls[0]?.[0] as { facts: readonly string[] }).facts
    expect(facts).toEqual(
      expect.arrayContaining([
        "장면 좌표 1. 출연: 주인공 / 장소: 거실 / 시각: 아침",
        "장면 좌표 2. 장소: 교문 앞 / 시각: 오후, 방과 후"
      ])
    )
  })

  it("returns a timed-out rewrite as a failure instead of throwing", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    reviseDraftMock.mockRejectedValueOnce(
      new AiProviderError("cli-timeout", "claude-code", "600초 안에 끝나지 않아 중단했습니다.")
    )

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.failure).toEqual({
      stage: "revise",
      kind: "timeout",
      message: "600초 안에 끝나지 않아 중단했습니다."
    })
    expect(result.revisionCount).toBe(0)
    expect(writeDraftFileMock).not.toHaveBeenCalled()
    expect(describeReviseOutcome(result)).toMatchObject({ status: "timeout", revisionCount: 0 })
    expect(describeReviseOutcome(result).warning).toContain("초안은 생성된 그대로입니다")
  })

  it("keeps the rewrites already accepted when a later check fails", async () => {
    checkContinuityMock
      .mockResolvedValueOnce([blockingContinuity])
      .mockRejectedValueOnce(new AiProviderError("connection-failed", "claude", "연결 끊김"))

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.failure).toMatchObject({ stage: "check", kind: "provider" })
    expect(result.revisionCount).toBe(1)
    expect(writeDraftFileMock).toHaveBeenCalledTimes(1)
    expect(describeReviseOutcome(result).status).toBe("failed")
  })

  it("still throws an error that is not a provider failure", async () => {
    checkContinuityMock.mockRejectedValueOnce(new TypeError("bug"))

    await expect(runReviseDraftWorkflow(baseOptions())).rejects.toThrow("bug")
  })

  it("records every round in the cache and logs one line per round", async () => {
    checkContinuityMock.mockResolvedValueOnce([blockingContinuity]).mockResolvedValue([])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.rounds.map((round) => round.round)).toEqual([1, 2])
    expect(result.rounds[0]?.rewrite?.acceptedSections).toEqual([0])
    const [uri, content] = fileWriteMock.mock.calls.at(-1) ?? []
    expect(String((uri as { path: string }).path)).toContain(".storyboard/cache/scenes/01-scene/revise-rounds.json")
    const record = JSON.parse(new TextDecoder().decode(content)) as { rounds: unknown[] }
    expect(record.rounds).toHaveLength(2)
    expect(loggerInfoMock.mock.calls.map((call) => call[0])).toEqual([
      "01-scene: 검사 1: 연속성 1건(높음 1) · 내부 모순 0건(높음 0) · 비평 0건 · 차단 1 → 재작성 1구간 중 1구간 반영",
      "01-scene: 검사 2: 연속성 0건(높음 0) · 내부 모순 0건(높음 0) · 비평 0건 · 차단 0 → 통과"
    ])
  })

  it("Q4: passes without revising when continuity issues are all low severity", async () => {
    checkContinuityMock.mockResolvedValue([lowContinuity])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 3 }))

    expect(result.passed).toBe(true)
    expect(result.revisionCount).toBe(0)
    expect(result.remainingBlocking).toBe(0)
    expect(reviseDraftMock).not.toHaveBeenCalled()
  })

  it("Q5: revises once then passes when the second check is clean", async () => {
    checkContinuityMock.mockResolvedValueOnce([blockingContinuity]).mockResolvedValue([])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 3 }))

    expect(result.passed).toBe(true)
    expect(result.revisionCount).toBe(1)
    expect(result.remainingBlocking).toBe(0)
    expect(reviseDraftMock).toHaveBeenCalledTimes(1)
    expect(writeDraftFileMock).toHaveBeenCalledTimes(1)
  })

  it("keeps a secret of the chronology out of everything but the continuity check (#339)", async () => {
    const secretLine = "7년 전, 준: 준이 남의 편지를 숨긴다 · 아는 인물: 준"
    const secretReason = "준이 남의 편지를 숨긴 일을 주인공이 이미 알고 있다"
    tellChronologyMock.mockResolvedValueOnce({
      kind: "read",
      telling: {
        gap: "앞 씬과의 사이: 사흘 뒤, 저녁",
        told: [{ event: { id: "post", when: { day: 2 }, what: "우체국에 다녀온다", who: ["jun"], from: "author" }, line: "하루 전, 준: 우체국에 다녀온다" }],
        checkOnly: [
          {
            event: { id: "letter", when: { before: { years: 7 } }, what: "준이 남의 편지를 숨긴다", who: ["jun"], reveal: "later", from: "author" },
            line: secretLine,
            why: "secret"
          }
        ],
        overLimit: []
      }
    })
    checkContinuityMock
      .mockResolvedValueOnce([{ original: "편지 이야기", reason: secretReason, severity: "high", secret: true }])
      .mockResolvedValue([])

    await runReviseDraftWorkflow(baseOptions({ maxIterations: 3 }))

    const [, facts, options] = checkContinuityMock.mock.calls[0] ?? []
    expect(facts).toEqual(expect.arrayContaining(["씬 사이 — 앞 씬과의 사이: 사흘 뒤, 저녁", "씬 사이 — 하루 전, 준: 우체국에 다녀온다"]))
    expect(facts).not.toContain(secretLine)
    expect(options).toMatchObject({ secrets: [secretLine] })
    const rewrite = JSON.stringify(reviseDraftMock.mock.calls[0]?.[0])
    expect(rewrite).toContain("편지 이야기")
    expect(rewrite).toContain("이 사실을 정하지 말 것")
    expect(rewrite).not.toContain("숨긴")
    expect(JSON.stringify(critiqueDraftMock.mock.calls)).not.toContain("숨긴")
  })

  it("keeps the current draft as a revision before writing the revised one", async () => {
    checkContinuityMock.mockResolvedValueOnce([blockingContinuity]).mockResolvedValue([])
    const archiveWrites = vi.fn(async (): Promise<void> => undefined)
    const options = baseOptions({ maxIterations: 3 })
    const dependencies = reviseDependencies({
      createDirectory: async () => undefined,
      writeFile: archiveWrites,
      exists: async () => true,
      readFile: async () => new TextEncoder().encode("---\nsceneStem: 01-scene\nformat: novel\n---\n이전 본문\n"),
      listFileNames: async () => [],
      delete: async () => undefined
    } as never)

    await runReviseDraftWorkflow({ ...options, dependencies })

    const archivedPaths = archiveWrites.mock.calls.map((call) => String((call as unknown[])[0]))
    expect(archivedPaths.some((path) => path.includes("/.storyboard/cache/revisions/"))).toBe(true)
    expect(archiveWrites.mock.invocationCallOrder[0]).toBeLessThan(writeDraftFileMock.mock.invocationCallOrder.at(-1) ?? 0)
  })

  it("curls straight dialogue quotes a revision wrote", async () => {
    checkContinuityMock.mockResolvedValueOnce([blockingContinuity]).mockResolvedValue([])
    reviseDraftMock.mockResolvedValueOnce('인물은 창가에서 "잠깐만." 하고 숨을 골랐다.')

    await runReviseDraftWorkflow(baseOptions({ maxIterations: 3 }))

    const written: string = JSON.stringify(writeDraftFileMock.mock.calls[0])
    expect(written).toContain("“잠깐만.”")
    expect(written).not.toContain('\\"잠깐만.\\"')
  })

  it("passes character cards to both critique and revision", async () => {
    critiqueDraftMock.mockResolvedValueOnce([highCritique]).mockResolvedValue([])

    await runReviseDraftWorkflow(baseOptions({ maxIterations: 1 }))

    const critiqueInput = critiqueDraftMock.mock.calls[0]?.[0] as {
      readonly characterCards: readonly string[]
    }
    const revisionInput = reviseDraftMock.mock.calls[0]?.[0] as {
      readonly characterCards: readonly string[]
    }

    expect(critiqueInput.characterCards).toEqual([
      "[주인공] 역할: main\n말투: 짧은 존댓말"
    ])
    expect(revisionInput.characterCards).toEqual(critiqueInput.characterCards)
  })

  it("passes the scene card's beats to both critique and revision (#266)", async () => {
    critiqueDraftMock.mockResolvedValueOnce([highCritique]).mockResolvedValue([])

    await runReviseDraftWorkflow(baseOptions({ maxIterations: 1 }))

    const critiqueInput = critiqueDraftMock.mock.calls[0]?.[0] as { readonly beats: readonly string[] }
    const revisionInput = reviseDraftMock.mock.calls[0]?.[0] as { readonly beats: readonly string[] }
    expect(critiqueInput.beats).toEqual(["아침을 먹는다", "하교한다"])
    expect(revisionInput.beats).toEqual(critiqueInput.beats)
  })

  it("Q6: stops at maxIterations and reports remaining blocking when issues persist", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    critiqueDraftMock.mockResolvedValue([highCritique])
    reviseDraftMock
      .mockResolvedValueOnce("인물은 창가에서 잠시 숨을 골랐다.")
      .mockResolvedValueOnce("인물은 문가에서 다시 숨을 골랐다.")

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.passed).toBe(false)
    expect(result.revisionCount).toBe(2)
    expect(result.remainingBlocking).toBeGreaterThanOrEqual(1)
    expect(reviseDraftMock).toHaveBeenCalledTimes(2)
    expect(result.instructions.length).toBeGreaterThan(0)
  })

  it("Q7: never revises when continuity issues stay low across iterations", async () => {
    checkContinuityMock.mockResolvedValue([lowContinuity, lowContinuity])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.passed).toBe(true)
    expect(result.revisionCount).toBe(0)
    expect(reviseDraftMock).not.toHaveBeenCalled()
  })

  it("preserves the original draft when a revision candidate is too short", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    reviseDraftMock.mockResolvedValueOnce("끝.")

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.preservedOriginal).toBe(true)
    expect(result.rejection).toMatchObject({ reason: "too-short", candidateLength: 2 })
    expect(result.revisionCount).toBe(0)
    expect(writeDraftFileMock).not.toHaveBeenCalled()
    expect(checkContinuityMock).toHaveBeenCalledTimes(1)
  })

  it("preserves the original draft when a revision was cut off at the output limit", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    reviseDraftMock.mockResolvedValueOnce({ text: "인물은 창가에서 잠시 숨을 골랐다.", isTruncated: true })

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.preservedOriginal).toBe(true)
    expect(result.rejection).toMatchObject({ reason: "truncated" })
    expect(result.revisionCount).toBe(0)
    expect(writeDraftFileMock).not.toHaveBeenCalled()
  })

  it("preserves the original draft when a revision adds a broken jamo", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    reviseDraftMock.mockResolvedValueOnce("인물은 창가에서 잠시 숨을 골랐ㅆ다.")

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.preservedOriginal).toBe(true)
    expect(result.rejection).toMatchObject({ reason: "broken-hangul" })
    expect(writeDraftFileMock).not.toHaveBeenCalled()
  })

  it("preserves the original draft when a revision adds a syllable outside common Hangul (#188)", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    reviseDraftMock.mockResolvedValueOnce("인물은 창가에서 반쯜 숨을 골랐다.")

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.preservedOriginal).toBe(true)
    expect(result.rejection).toMatchObject({ reason: "broken-hangul" })
    expect(writeDraftFileMock).not.toHaveBeenCalled()
  })

  it("does not write an earlier valid candidate when a later candidate is rejected", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    reviseDraftMock
      .mockResolvedValueOnce("인물은 창가에서 오래 숨을 골랐다.")
      .mockResolvedValueOnce("끝.")

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.preservedOriginal).toBe(true)
    expect(result.revisionCount).toBe(1)
    expect(writeDraftFileMock).not.toHaveBeenCalled()
  })

  it("checks once and never revises when maxIterations is zero", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 0 }))

    expect(result.passed).toBe(false)
    expect(result.revisionCount).toBe(0)
    expect(reviseDraftMock).not.toHaveBeenCalled()
    expect(checkContinuityMock).toHaveBeenCalledTimes(1)
  })

  it("does not run any check when cancelled before the loop starts", async () => {
    const result = await runReviseDraftWorkflow(baseOptions({ shouldCancel: () => true }))

    expect(result.cancelled).toBe(true)
    expect(result.passed).toBe(false)
    expect(result.revisionCount).toBe(0)
    expect(checkContinuityMock).not.toHaveBeenCalled()
    expect(reviseDraftMock).not.toHaveBeenCalled()
  })

  it("counts only high-severity critique issues as blocking", async () => {
    const lowCritique: DraftCritiqueIssue = { category: "repetition", severity: "low", comment: "사소함" }
    critiqueDraftMock.mockResolvedValue([lowCritique])

    const result = await runReviseDraftWorkflow(baseOptions())

    expect(result.passed).toBe(true)
    expect(result.remainingBlocking).toBe(0)
    expect(reviseDraftMock).not.toHaveBeenCalled()
  })

  it("G-3: makes one scoped revision call when only a single agent is targeted", async () => {
    checkContinuityMock.mockResolvedValueOnce([blockingContinuity]).mockResolvedValue([])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.passed).toBe(true)
    expect(result.revisionCount).toBe(1)
    expect(reviseDraftMock).toHaveBeenCalledTimes(1)
  })

  it("G-3: combines canon/persona/narrator instructions into one revision call", async () => {
    const purposeCritique: DraftCritiqueIssue = { category: "purpose", severity: "high", comment: "목적 미달" }
    checkContinuityMock.mockResolvedValueOnce([blockingContinuity]).mockResolvedValue([])
    critiqueDraftMock.mockResolvedValueOnce([highCritique, purposeCritique]).mockResolvedValue([])

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2 }))

    expect(result.passed).toBe(true)
    expect(result.revisionCount).toBe(1)
    expect(reviseDraftMock).toHaveBeenCalledTimes(1)
  })

  it("QAS-C3-12: does not early-pass on a high score when reviseScoreThreshold is 0", async () => {
    const lowCritique: DraftCritiqueIssue = { category: "repetition", severity: "low", comment: "사소함" }
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    critiqueDraftMock.mockResolvedValue([lowCritique])
    reviseDraftMock
      .mockResolvedValueOnce("인물은 창가에서 잠시 숨을 골랐다.")
      .mockResolvedValueOnce("인물은 문가에서 다시 숨을 골랐다.")

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2, reviseScoreThreshold: 0 }))

    expect(result.passed).toBe(false)
    expect(result.revisionCount).toBe(2)
    expect(result.remainingBlocking).toBeGreaterThanOrEqual(1)
    expect(reviseDraftMock).toHaveBeenCalledTimes(2)
  })

  it("cancels as the revision phase begins without applying or writing", async () => {
    checkContinuityMock.mockResolvedValue([blockingContinuity])
    critiqueDraftMock.mockResolvedValue([highCritique])
    let cancelChecks = 0
    const shouldCancel = (): boolean => {
      cancelChecks += 1
      return cancelChecks > 2
    }

    const result = await runReviseDraftWorkflow(baseOptions({ maxIterations: 2, shouldCancel }))

    expect(result.cancelled).toBe(true)
    expect(result.passed).toBe(false)
    expect(result.revisionCount).toBe(0)
    expect(reviseDraftMock).not.toHaveBeenCalled()
    expect(writeDraftFileMock).not.toHaveBeenCalled()
  })
})

describe("describeReviseOutcome", () => {
  function finishedRevision(overrides: Partial<ReviseDraftWorkflowResult>): ReviseDraftWorkflowResult {
    return {
      passed: false,
      revisionCount: 2,
      remainingBlocking: 1,
      cancelled: false,
      instructions: ["반복: 같은 화제가 두 번 시작된다", "목적 (\"그만해\"): 갈등이 평평하다"],
      preservedOriginal: false,
      rounds: [],
      ...overrides
    }
  }

  it("names every finding the rewrite limit left unresolved", () => {
    const outcome = describeReviseOutcome(finishedRevision({}))

    expect(outcome.status).toBe("applied")
    expect(outcome.warning).toBe(
      "검수 지적 2건(막는 지적 1건)을 재작성 한도 안에 풀지 못했습니다. 재작성 2회는 반영했습니다.\n" +
        "- 반복: 같은 화제가 두 번 시작된다\n" +
        "- 목적 (\"그만해\"): 갈등이 평평하다"
    )
  })

  it("says the draft is as generated when no rewrite was made", () => {
    const outcome = describeReviseOutcome(finishedRevision({ revisionCount: 0 }))

    expect(outcome.status).toBe("unresolved")
    expect(outcome.warning).toContain("초안은 생성된 그대로입니다.")
  })

  it("warns about nothing when the last check passed or the run was cancelled", () => {
    expect(describeReviseOutcome(finishedRevision({ passed: true })).warning).toBeUndefined()
    expect(describeReviseOutcome(finishedRevision({ cancelled: true })).warning).toBeUndefined()
  })
})
