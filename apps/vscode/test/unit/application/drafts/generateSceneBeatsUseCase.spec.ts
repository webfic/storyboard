import { beforeEach, describe, expect, it, vi } from "vitest"
import * as vscode from "vscode"

const buildSceneContextMock = vi.fn()

vi.mock("@storyboard/story-model", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storyboard/story-model")>())
}))
import { GenerateSceneBeatsUseCase } from '../../../../../../packages/story-app/src/drafts/generateSceneBeatsUseCase';
import { planSceneBeatCount, SceneParseError } from "@storyboard/story-format";
import type { SceneFixedTimes } from "../../../../../../packages/story-app/src/scenes/sceneQuestionDesk"
import type { SceneBeat } from "@storyboard/story-format"

const sceneUri = vscode.Uri.file("/workspace/scene/01-intro.card")
const workspaceRoot = vscode.Uri.file("/workspace")

function scene(overrides: Record<string, unknown> = {}): unknown {
  return {
    stem: "01-intro",
    order: 1,
    orderText: "01",
    slug: "intro",
    frontmatter: { targetWordCount: 4000 },
    card: { type: "scene", id: "01-intro", purpose: "첫 만남", summary: "01-intro.summary.md" },
    summaryText: "준서가 하나를 만난다.\n",
    body: "[목적]\n첫 만남\n\n준서가 하나를 만난다.\n",
    ...overrides
  }
}

function createUseCase(sceneFile: unknown, fixed: SceneFixedTimes = { lines: [] }): {
  proposeSceneBeats: ReturnType<typeof vi.fn>
  writeBeats: ReturnType<typeof vi.fn>
  useCase: GenerateSceneBeatsUseCase
} {
  const proposeSceneBeats = vi.fn(async () => [
    { text: "첫 비트", cast: [] },
    { text: "둘째 비트", cast: [] },
    { text: "셋째 비트", cast: [] }
  ])
  const writeBeats = vi.fn(async () => undefined)
  const read = vi.fn(async () => {
    if (sceneFile instanceof Error) {
      throw sceneFile
    }
    return sceneFile
  })

  return {
    proposeSceneBeats,
    writeBeats,
    useCase: new GenerateSceneBeatsUseCase({
      logger: { error: vi.fn(), warn: vi.fn() } as never,
      configBridge: {
        isAutoBeatsEnabled: () => true,
        getCharsPerBeat: () => 1500,
        getMinBeats: () => 2
      } as never,
      aiGateway: {
        createService: () => ({ proposeSceneBeats }),
        getTaskProvider: (task: string) => `provider:${task}`
      } as never,
      scenes: { readByUri: read, writeBeatsByUri: writeBeats } as never,
      sceneContext: { build: buildSceneContextMock, buildNarrative: vi.fn() },
      questions: { fixedTimes: vi.fn(async () => fixed) }
    })
  }
}

describe("planSceneBeatCount", () => {
  it("divides the target length by the chars-per-beat budget and keeps the floor", () => {
    expect(planSceneBeatCount(3000, 1500, 5)).toBe(5)
    expect(planSceneBeatCount(15000, 1500, 5)).toBe(10)
    expect(planSceneBeatCount(undefined, 1500, 5)).toBe(5)
    expect(planSceneBeatCount(0, 1500, 5)).toBe(5)
  })
})

describe("GenerateSceneBeatsUseCase", () => {
  beforeEach(() => {
    buildSceneContextMock.mockReset().mockResolvedValue({
      characters: [{ id: "junseo", name: "준서" }, { id: "hana", name: "하나", aliases: ["한아"] }]
    })
  })

  it("writes coordinate beats with the cast moved to card ids", async () => {
    const { useCase, proposeSceneBeats, writeBeats } = createUseCase(scene())
    proposeSceneBeats.mockResolvedValueOnce([
      { text: "준서가 문을 연다.", cast: ["준서"], place: "방송실", time: "아침" },
      { text: "한아가 들어선다.", cast: ["한아", "낯선 이"], place: "방송실" },
      { text: "좌표 없는 사건.", cast: [] }
    ])

    const result = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })

    const beats = [
      { text: "준서가 문을 연다.", cast: ["junseo"], place: "방송실", time: { day: 1, part: "morning", from: "agent" } },
      { text: "한아가 들어선다.", cast: ["hana", "낯선 이"], place: "방송실" },
      "좌표 없는 사건."
    ]
    expect(result).toEqual({ ok: true, kind: "proposed", beats, written: true })
    expect(writeBeats).toHaveBeenCalledWith(sceneUri, beats)
  })

  it("reads the proposed times in order, so a beat past midnight falls on the next day (#333)", async () => {
    const { useCase, proposeSceneBeats } = createUseCase(scene())
    proposeSceneBeats.mockResolvedValueOnce([
      { text: "불이 꺼진다.", cast: [], time: "밤 11시 50분" },
      { text: "문이 열린다.", cast: [] },
      { text: "준서가 나간다.", cast: [], time: "밤 12시 10분" }
    ])

    const result = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })

    expect(result).toMatchObject({
      beats: [
        { time: { day: 1, clock: "23:50", from: "agent" } },
        "문이 열린다.",
        { time: { day: 2, clock: "00:10", from: "agent" } }
      ]
    })
  })

  it("proposes beats sized to the target length and writes them to the card", async () => {
    const { useCase, proposeSceneBeats, writeBeats } = createUseCase(scene())

    const result = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })

    expect(result).toEqual({ ok: true, kind: "proposed", beats: ["첫 비트", "둘째 비트", "셋째 비트"], written: true })
    expect(proposeSceneBeats).toHaveBeenCalledWith(
      {
        sceneBody: "[목적]\n첫 만남\n",
        summary: "준서가 하나를 만난다.\n",
        grounding: undefined,
        characterNames: ["준서", "하나"],
        beatCount: 3
      },
      { providerId: "provider:sceneBeats", attribution: { primary: { kind: "scene", id: "01-intro" } } }
    )
    expect(writeBeats).toHaveBeenCalledWith(sceneUri, ["첫 비트", "둘째 비트", "셋째 비트"])
  })

  it("keeps existing beats unless forced", async () => {
    const withBeats = scene({ card: { type: "scene", id: "01-intro", beats: ["기존 비트"] } })
    const { useCase, proposeSceneBeats, writeBeats } = createUseCase(withBeats)

    const kept = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })
    expect(kept).toEqual({ ok: true, kind: "kept", beats: ["기존 비트"] })
    expect(proposeSceneBeats).not.toHaveBeenCalled()

    const forced = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card", force: true })
    expect(forced.kind).toBe("proposed")
    expect(writeBeats).toHaveBeenCalledTimes(1)
  })

  it("tells the model the fixed times and starts the first beat when the author said", async () => {
    const { useCase, proposeSceneBeats } = createUseCase(scene(), {
      start: { kind: "start", day: 1, part: "evening", from: "author" },
      lines: ["시작 저녁", "연대기의 약속 오후 4시 기차"]
    })

    const result = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })

    expect(proposeSceneBeats.mock.calls[0]?.[0]).toMatchObject({ fixedTimes: ["시작 저녁", "연대기의 약속 오후 4시 기차"] })
    expect(result).toMatchObject({
      ok: true,
      beats: [{ text: "첫 비트", time: { day: 1, part: "evening", from: "author" } }, "둘째 비트", "셋째 비트"]
    })
  })

  it("sends no fixed times when nothing is fixed, so the prompt stays as before", async () => {
    const { useCase, proposeSceneBeats } = createUseCase(scene())

    await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })

    expect(proposeSceneBeats.mock.calls[0]?.[0]).not.toHaveProperty("fixedTimes")
  })

  it("keeps the author's beat times on --force, and writes nothing when one has no place", async () => {
    const authored: SceneBeat[] = [
      "기존 비트",
      { text: "기차 비트", time: { day: 1, clock: "16:00", from: "author" } }
    ]
    const carried = createUseCase(scene({ card: { type: "scene", id: "01-intro", beats: authored } }))
    carried.proposeSceneBeats.mockResolvedValueOnce([
      { text: "새 첫 비트", cast: [], time: "오후 2시" },
      { text: "새 기차 비트", cast: [], time: "오후 4시" }
    ])

    const kept = await carried.useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card", force: true })

    expect(carried.proposeSceneBeats.mock.calls[0]?.[0]).toMatchObject({
      fixedTimes: ["작가가 정한 시각 오후 4시 — 기차 비트"]
    })
    expect(kept).toMatchObject({
      ok: true,
      beats: [
        { text: "새 첫 비트", time: { clock: "14:00", from: "agent" } },
        { text: "새 기차 비트", time: { clock: "16:00", from: "author" } }
      ]
    })

    const refused = createUseCase(scene({ card: { type: "scene", id: "01-intro", beats: authored } }))
    const result = await refused.useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card", force: true })

    expect(result).toMatchObject({
      ok: false,
      kind: "unplaced",
      unplaced: [{ beat: 2, text: "기차 비트", time: "오후 4시", offscreen: [] }]
    })
    expect(refused.writeBeats).not.toHaveBeenCalled()
  })

  it("does not refuse --force over the start it wrote itself when the fresh first beat has no time", async () => {
    const started: SceneBeat[] = [{ text: "기존 첫 비트", time: { day: 1, clock: "15:40", from: "author" } }, "기존 둘째 비트"]
    const { useCase } = createUseCase(scene({ card: { type: "scene", id: "01-intro", beats: started } }), {
      start: { kind: "start", day: 1, clock: "15:40", from: "author" },
      lines: ["시작 오후 3시 40분"]
    })

    const result = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card", force: true })

    expect(result).toMatchObject({
      ok: true,
      beats: [{ text: "첫 비트", time: { day: 1, clock: "15:40", from: "author" } }, "둘째 비트", "셋째 비트"]
    })
  })

  it("returns the proposal without writing on a dry run", async () => {
    const { useCase, writeBeats } = createUseCase(scene())

    const result = await useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card", dryRun: true })

    expect(result).toMatchObject({ ok: true, kind: "proposed", written: false })
    expect(writeBeats).not.toHaveBeenCalled()
  })

  it("fails on an empty proposal and on an unreadable scene", async () => {
    const empty = createUseCase(scene())
    empty.proposeSceneBeats.mockResolvedValueOnce([])
    expect(await empty.useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })).toMatchObject({
      ok: false,
      kind: "failed"
    })
    expect(empty.writeBeats).not.toHaveBeenCalled()

    const unreadable = createUseCase(new SceneParseError("missing-scene-summary-file", "summary 파일이 없습니다."))
    expect(await unreadable.useCase.execute({ workspaceRoot, sceneUri, fileName: "01-intro.card" })).toMatchObject({
      ok: false,
      kind: "failed",
      message: expect.stringContaining("summary 파일이 없습니다.")
    })
  })
})
