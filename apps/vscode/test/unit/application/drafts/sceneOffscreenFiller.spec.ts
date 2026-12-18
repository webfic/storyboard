import { describe, expect, it, vi } from "vitest"
import type { BeatTime, SceneBeat, StoryChronology } from "@storyboard/story-format"
import { SceneOffscreenFiller } from "../../../../../../packages/story-app/src/drafts/sceneOffscreenFiller"
import { findMovesToCheck, type BeatMove } from "../../../../../../packages/story-drafts/src/pipeline/beatMoves"

const time = (clock: string): BeatTime => ({ day: 1, clock, from: "agent" })

const beats: SceneBeat[] = [
  { text: "하나와 준이 항구에서 헤어진다.", cast: ["hana", "jun"], place: "항구", time: time("16:00") },
  { text: "하나가 혼자 등대에 오른다.", cast: ["hana"], place: "등대", time: time("17:00") },
  { text: "둘이 시장에서 다시 만난다.", cast: ["hana", "jun"], place: "시장", time: time("20:30") }
]

const characters = [
  { id: "hana", name: "하나" },
  { id: "jun", name: "준", aliases: ["준이"] }
]

interface TestBundle {
  readonly kind: string
  readonly header: { readonly kind: string; readonly id: string; readonly slug: string; readonly name: string }
}

interface FillerUnderTest {
  readonly filler: SceneOffscreenFiller
  readonly proposeSceneOffscreen: ReturnType<typeof vi.fn>
  readonly loadRoster: ReturnType<typeof vi.fn>
}

const bundle = (kind: string, id: string, slug: string, name: string): TestBundle => ({ kind, header: { kind, id, slug, name } })

function createFiller(
  proposals: unknown[] | Error,
  chronology: StoryChronology = { scenes: [{ scene: "scene-a", day: 3, from: "author" }], events: [] }
): FillerUnderTest {
  const proposeSceneOffscreen = vi.fn(async () => {
    if (proposals instanceof Error) {
      throw proposals
    }
    return proposals
  })
  const loadRoster = vi.fn(async () => ({
    bundles: [
      bundle("character", "hana-id", "hana", "하나"),
      bundle("character", "jun-id", "jun", "준"),
      bundle("background", "bg-harbor", "harbor", "항구"),
      bundle("background", "bg-market", "market", "시장")
    ]
  }))
  const filler = new SceneOffscreenFiller({
    aiGateway: {
      createService: () => ({ proposeSceneOffscreen }),
      getTaskProvider: (task: string) => `provider:${task}`
    } as never,
    scenes: {
      loadRoster: vi.fn(async () => ({
        entries: [
          { file: { stem: "001-scene-a", order: 1 }, content: { header: { id: "scene-a" } } },
          { file: { stem: "002-scene-z", order: 2 }, content: { header: { id: "scene-z" } } }
        ]
      }))
    } as never,
    cards: { loadRoster } as never,
    chronology: { read: vi.fn(async () => chronology) } as never,
    findMoves: (written: readonly SceneBeat[]): BeatMove[] => findMovesToCheck(written, { minimumMinutes: 120, minimumSkippedBeats: 5 })
  })

  return { filler, proposeSceneOffscreen, loadRoster }
}

const request = (written: readonly SceneBeat[] = beats): Parameters<SceneOffscreenFiller["fill"]>[0] => ({
  workspaceRoot: {} as never,
  stem: "001-scene-a",
  beats: written,
  characters
})

describe("SceneOffscreenFiller (#339)", () => {
  it("fills the gap on the beat where the absence starts, as the agent's entry", async () => {
    const { filler, proposeSceneOffscreen } = createFiller([
      { who: "준이", beat: 2, place: "market", doing: "생선을 산다", known: 3 }
    ])

    const fill = await filler.fill(request())

    expect(fill.beats[1]).toMatchObject({
      offscreen: [{ who: "jun", place: "시장", doing: "생선을 산다", known: 3, from: "agent" }]
    })
    expect(fill.filled).toEqual([{ who: "jun", beat: 2, place: "시장", doing: "생선을 산다" }])
    expect(fill.open).toBe(0)
    expect(proposeSceneOffscreen).toHaveBeenCalledWith(
      expect.objectContaining({
        characterNames: ["하나", "준"],
        placeNames: ["항구", "시장"],
        gaps: ["- 준: 비트 2부터 비트 2까지 화면 밖 (앞: 비트 1 항구, 다시 나옴: 비트 3 시장)"],
        knownEvents: []
      }),
      expect.objectContaining({ providerId: "provider:sceneOffscreen" })
    )
  })

  it("drops places and characters the cards do not have and a learning beat outside the scene", async () => {
    const { filler } = createFiller([
      { who: "소라", beat: 2, doing: "잔다", known: false },
      { who: "jun", beat: 7, place: "달나라", doing: "볼일을 본다", known: 9 }
    ])

    const fill = await filler.fill(request())

    expect(fill.beats[1]).toMatchObject({ offscreen: [{ who: "jun", doing: "볼일을 본다", known: false, from: "agent" }] })
    expect(fill.filled).toEqual([{ who: "jun", beat: 2, doing: "볼일을 본다" }])
  })

  it("leaves a gap a chronology event of that person already covers, without a call", async () => {
    const { filler, proposeSceneOffscreen } = createFiller([], {
      scenes: [{ scene: "scene-a", day: 3, from: "author" }],
      events: [{ id: "e1", when: { day: 3, clock: "18:00" }, what: "가게를 본다", who: ["jun-id"], from: "author" }]
    })

    const fill = await filler.fill(request())

    expect(proposeSceneOffscreen).not.toHaveBeenCalled()
    expect(fill).toMatchObject({ filled: [], coveredByChronology: 1, open: 0 })
  })

  it("shows the model only the day's events that may be told", async () => {
    const { filler, proposeSceneOffscreen } = createFiller([], {
      scenes: [{ scene: "scene-a", day: 3, from: "author" }],
      events: [
        { id: "e1", when: { day: 3, clock: "09:00" }, what: "아침을 먹는다", who: ["hana-id"], from: "author" },
        { id: "e2", when: { day: 3, clock: "10:00" }, what: "몰래 편지를 쓴다", who: ["hana-id"], reveal: "scene-z", from: "author" }
      ]
    })

    const fill = await filler.fill(request())

    expect(proposeSceneOffscreen).toHaveBeenCalledWith(
      expect.objectContaining({ knownEvents: ["- 오전 9시 하나: 아침을 먹는다"] }),
      expect.anything()
    )
    expect(fill).toMatchObject({ filled: [], open: 1 })
  })

  it("makes no call when nobody leaves and comes back elsewhere, and keeps a person's existing entry", async () => {
    const still = createFiller([])
    const stayed = await still.filler.fill(request([beats[0] as SceneBeat, beats[0] as SceneBeat]))
    expect(still.proposeSceneOffscreen).not.toHaveBeenCalled()
    expect(still.loadRoster).not.toHaveBeenCalled()
    expect(stayed).toMatchObject({ filled: [], coveredByChronology: 0, open: 0 })

    const written: SceneBeat[] = [
      beats[0] as SceneBeat,
      { ...(beats[1] as object), offscreen: [{ who: "hana", doing: "기다린다", known: true, from: "author" }] } as SceneBeat,
      beats[2] as SceneBeat
    ]
    const kept = createFiller([{ who: "하나", beat: 2, doing: "다른 일", known: false }])
    const fill = await kept.filler.fill(request(written))
    expect(fill.beats[1]).toMatchObject({ offscreen: [{ who: "hana", doing: "기다린다", from: "author" }] })
    expect(fill.filled).toEqual([])
  })

  it("keeps the beats and reports the failure when the call fails", async () => {
    const { filler } = createFiller(new Error("model down"))

    const fill = await filler.fill(request())

    expect(fill.beats).toEqual(beats)
    expect(fill.open).toBe(1)
    expect(fill.failure).toContain("화면 밖 항목을 채우지 못했습니다")
  })
})
