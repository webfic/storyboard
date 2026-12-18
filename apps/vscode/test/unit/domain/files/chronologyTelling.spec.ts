import { describe, expect, it } from "vitest"
import {
  chronologyCheckLines,
  chronologyHashInput,
  chronologyPromptLines,
  describeToldChronology,
  tellChronology,
  type ChronologySceneSketch,
  type ChronologyTelling,
} from "@storyboard/story-chronology"
import { type ChronologyEvent, type StoryChronology } from "@storyboard/story-format"

const names: ReadonlyMap<string, string> = new Map([
  ["hana", "하나"],
  ["jun", "준"],
  ["sora", "소라"],
  ["bg-shop", "준의 가게"]
])

const nameOf = (id: string): string => names.get(id) ?? id

function sketch(id: string, order: number, cast: readonly string[], part?: "morning" | "evening"): ChronologySceneSketch {
  return {
    id,
    order,
    stem: `00${order}-${id}`,
    title: id,
    cast,
    anchors: part === undefined ? [] : [{ kind: "start", day: 1, part, from: "author" }],
    beats: []
  }
}

const scenes: readonly ChronologySceneSketch[] = [
  sketch("s1", 1, ["hana", "jun"], "morning"),
  sketch("s2", 2, ["hana"], "morning"),
  sketch("s3", 3, ["hana", "jun"], "evening"),
  sketch("s4", 4, ["hana", "jun"], "evening")
]

function event(id: string, when: ChronologyEvent["when"], what: string, extra: Partial<ChronologyEvent> = {}): ChronologyEvent {
  return { id, when, what, who: ["jun"], from: "author", ...extra }
}

function chronologyWith(events: readonly ChronologyEvent[]): StoryChronology {
  return {
    scenes: [
      { scene: "s1", day: 1, from: "author" },
      { scene: "s2", day: 2, from: "author" },
      { scene: "s3", day: 5, from: "author" },
      { scene: "s4", day: 5, from: "author" }
    ],
    events
  }
}

function tellAt(sceneId: string, events: readonly ChronologyEvent[], focal?: string): ChronologyTelling {
  return tellChronology({
    chronology: chronologyWith(events),
    scenes,
    sceneId,
    nameOf,
    ...(focal === undefined ? {} : { focal })
  })
}

describe("tellChronology: the gap to the scene before (#339)", () => {
  it("counts the days from the scene before in reading order and adds the start of the scene", () => {
    expect(tellAt("s3", []).gap).toBe("앞 씬과의 사이: 사흘 뒤, 저녁")
    expect(tellAt("s2", []).gap).toBe("앞 씬과의 사이: 다음 날, 아침")
    expect(tellAt("s4", []).gap).toBe("앞 씬과의 사이: 같은 날, 저녁")
    expect(tellAt("s1", []).gap).toBeUndefined()
  })

  it("says nothing when the scene before is not placed, and steps over a flashback", () => {
    const unplaced: StoryChronology = { ...chronologyWith([]), scenes: chronologyWith([]).scenes.filter(({ scene }) => scene !== "s2") }
    expect(tellChronology({ chronology: unplaced, scenes, sceneId: "s3", nameOf }).gap).toBeUndefined()

    const withFlashback: StoryChronology = {
      ...chronologyWith([]),
      scenes: [
        { scene: "s1", day: 1, from: "author" },
        { scene: "s2", before: { years: 7 }, aside: "past", from: "author" },
        { scene: "s3", day: 5, from: "author" }
      ]
    }
    expect(tellChronology({ chronology: withFlashback, scenes, sceneId: "s3", nameOf }).gap).toBe(
      "앞 씬과의 사이: 나흘 뒤, 저녁"
    )
    expect(tellChronology({ chronology: withFlashback, scenes, sceneId: "s2", nameOf }).gap).toBe("회상: 앞 씬보다 약 7년 전, 아침")
  })

  it("tells a flashback before the first scene from the start of the story, never as a day number", () => {
    const telling: ChronologyTelling = tellChronology({
      chronology: { scenes: [{ scene: "s1", before: { years: 7 }, aside: "past", from: "author" }], events: [] },
      scenes,
      sceneId: "s1",
      nameOf
    })

    expect(telling.gap).toBe("회상: 이야기가 시작되기 7년 전, 아침")
    expect(chronologyPromptLines(telling).join("\n")).not.toMatch(/일째/)
  })
})

describe("tellChronology: what the cast did off screen (#339)", () => {
  const events: readonly ChronologyEvent[] = [
    event("before-s1", { before: { years: 2 } }, "가게를 연다", { place: "bg-shop" }),
    event("day2", { day: 2, part: "evening" }, "우체국에 다녀온다"),
    event("day4", { day: 4, clock: "10:00" }, "배를 고친다", { who: ["jun", "sora"] }),
    event("day5-before", { day: 5, part: "morning" }, "시장에 간다"),
    event("day5-after", { day: 5, part: "night" }, "가게 문을 닫는다"),
    event("day5-unknown", { day: 5 }, "편지를 받는다"),
    event("sora-only", { day: 3 }, "섬을 떠난다", { who: ["sora"] })
  ]

  it("tells only the events of the cast since they last appeared, before the scene starts", () => {
    const telling: ChronologyTelling = tellAt("s3", events)

    expect(telling.told.map(({ event: told }) => told.id)).toEqual(["day2", "day4", "day5-before"])
    expect(telling.told.map(({ line }) => line)).toEqual([
      "사흘 전 저녁, 준: 우체국에 다녀온다",
      "하루 전 오전 10시, 준, 소라: 배를 고친다",
      "같은 날 아침, 준: 시장에 간다"
    ])
  })

  it("tells a character's whole past at the first appearance, with the place by name", () => {
    expect(tellAt("s1", events).told.map(({ line }) => line)).toEqual(["약 2년 전, 준: 가게를 연다 (준의 가게)"])
  })

  it("says whether the point-of-view character knows it", () => {
    const known: readonly ChronologyEvent[] = [
      event("told-hana", { day: 4 }, "배를 판다", { knows: ["jun", "hana"] }),
      event("hana-learns", { day: 4, part: "noon" }, "빚을 진다", { learns: [{ who: "hana", scene: "s3" }] }),
      event("secret-to-hana", { day: 4, part: "evening" }, "약을 산다")
    ]

    expect(tellAt("s3", known, "hana").told.map(({ line }) => line)).toEqual([
      "하루 전 낮, 준: 빚을 진다 · 시점 인물은 이 씬에서 알게 됨",
      "하루 전 저녁, 준: 약을 산다 · 시점 인물은 모름",
      "하루 전, 준: 배를 판다 · 시점 인물도 앎"
    ])
    expect(tellAt("s3", known, "jun").told.every(({ line }) => !line.includes("시점 인물"))).toBe(true)
  })

  it("keeps the latest eight and names the rest", () => {
    const many: readonly ChronologyEvent[] = Array.from({ length: 10 }, (_, index) =>
      event(`e${index}`, { day: 3, clock: `${String(8 + index).padStart(2, "0")}:00` }, `일 ${index}`)
    )
    const telling: ChronologyTelling = tellAt("s3", many)

    expect(telling.told.map(({ event: told }) => told.id)).toEqual(["e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9"])
    expect(telling.overLimit).toEqual(["e0", "e1"])
  })
})

describe("tellChronology: secrets go to the check only (#339)", () => {
  const secret: ChronologyEvent = event("letter", { day: 4 }, "남의 편지를 숨긴다", {
    reveal: "s4",
    learns: [{ who: "hana", scene: "s4" }]
  })

  it("keeps a secret out of generation before its reveal and gives it to the check with who knows it", () => {
    const telling: ChronologyTelling = tellAt("s3", [secret], "hana")

    expect(telling.told).toEqual([])
    expect(telling.checkOnly.map(({ why }) => why)).toEqual(["secret"])
    expect(chronologyCheckLines(telling)).toEqual([
      "4일째, 준: 남의 편지를 숨긴다 · 아는 인물: 준 · 뒤의 씬에서 알게 되는 인물: 하나"
    ])
    expect(chronologyPromptLines(telling).join("\n")).not.toContain("편지")
  })

  it("tells it in the scene that reveals it, even when it happened before the cast last appeared", () => {
    const telling: ChronologyTelling = tellAt("s4", [secret], "hana")

    expect(telling.checkOnly).toEqual([])
    expect(telling.told.map(({ line }) => line)).toEqual([
      "하루 전, 준: 남의 편지를 숨긴다 · 시점 인물은 이 씬에서 알게 됨 · 이 씬에서 밝혀짐"
    ])
  })

  it("tells a secret marked tell only where someone who knows it is in the scene, and marks it unrevealed", () => {
    const toldSecret: ChronologyEvent = { ...secret, tell: true }

    expect(tellAt("s3", [toldSecret]).told.map(({ line }) => line)).toEqual([
      "하루 전, 준: 남의 편지를 숨긴다 · 아직 밝히지 않은 일, 아는 인물: 준"
    ])

    const onlyHana: StoryChronology = chronologyWith([{ ...toldSecret, who: ["sora"], learns: [{ who: "hana", scene: "s4" }] }])
    const telling: ChronologyTelling = tellChronology({ chronology: onlyHana, scenes, sceneId: "s3", nameOf })
    expect(telling.told).toEqual([])
    expect(telling.checkOnly.map(({ why }) => why)).toEqual(["no-knower"])
  })

  it("still gives the check its secrets when the scene is not placed", () => {
    const unplaced: StoryChronology = { scenes: [], events: [secret] }
    const telling: ChronologyTelling = tellChronology({ chronology: unplaced, scenes, sceneId: "s3", nameOf })

    expect(telling.gap).toBeUndefined()
    expect(telling.told).toEqual([])
    expect(telling.checkOnly.map(({ event: checked }) => checked.id)).toEqual(["letter"])
  })
})

describe("what the trace and the input hash keep (#339)", () => {
  it("leaves both out when there is nothing to tell", () => {
    const quiet: ChronologyTelling = tellAt("s1", [])

    expect(describeToldChronology(quiet)).toBeUndefined()
    expect(chronologyHashInput(quiet)).toBeUndefined()
    expect(chronologyHashInput(undefined)).toBeUndefined()
  })

  it("records ids with the lines told for the trace and the events themselves for the hash", () => {
    const told: ChronologyEvent = event("day4", { day: 4 }, "배를 고친다")
    const secret: ChronologyEvent = event("letter", { day: 4 }, "남의 편지를 숨긴다", { reveal: "s4" })
    const telling: ChronologyTelling = tellAt("s3", [told, secret])

    expect(describeToldChronology(telling)).toEqual({
      gap: "앞 씬과의 사이: 사흘 뒤, 저녁",
      told: [{ event: "day4", line: "하루 전, 준: 배를 고친다" }],
      checkOnly: [{ event: "letter", line: "4일째, 준: 남의 편지를 숨긴다 · 아는 인물: 준", why: "secret" }]
    })
    expect(chronologyHashInput(telling)).toEqual({ gap: "앞 씬과의 사이: 사흘 뒤, 저녁", told: [told], checkOnly: [secret] })
  })
})
