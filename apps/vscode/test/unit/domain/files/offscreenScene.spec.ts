import { describe, expect, it } from "vitest"
import { findCoveringEvents, listToldDayEvents } from "@storyboard/story-chronology"
import {
  tellOffscreen,
  type BeatTime,
  type SceneBeat,
  type StoryChronology,
} from "@storyboard/story-format"

const at = (day: number, clock: string): BeatTime => ({ day, clock, from: "author" })

const chronology: StoryChronology = {
  scenes: [
    { scene: "scene-a", day: 3, from: "author" },
    { scene: "scene-past", day: 1, aside: "past", from: "author" }
  ],
  events: [
    { id: "e1", when: { day: 3, clock: "18:00" }, what: "가게 문을 닫는다", who: ["jun-id"], from: "author" },
    { id: "e2", when: { day: 3, clock: "14:00", until: "17:30" }, what: "병원에 간다", who: ["sora-id"], from: "author" },
    { id: "e3", when: { day: 3, part: "night" }, what: "몰래 편지를 쓴다", who: ["jun-id"], reveal: "scene-z", from: "author" },
    { id: "e4", when: { day: 2, clock: "18:00" }, what: "전날 일", who: ["jun-id"], from: "author" },
    { id: "e5", when: { day: 3, clock: "09:00" }, what: "모두 아침을 먹는다", who: ["hana-id"], reveal: "scene-z", tell: true, from: "author" },
    {
      id: "e6",
      when: { day: 3, clock: "07:00" },
      what: "남의 부탁으로 짐을 맡는다",
      who: ["jun-id"],
      knows: ["sora-id"],
      reveal: "scene-z",
      tell: true,
      from: "author"
    }
  ]
}

const readingOrder = [
  { id: "scene-a", order: 1 },
  { id: "scene-z", order: 5 },
  { id: "scene-b", order: 6 }
]

describe("findCoveringEvents (#339)", () => {
  it("finds an event of the same person that falls inside the absence on the scene's day", () => {
    const covering = findCoveringEvents(chronology, "scene-a", { who: "jun-id", from: at(1, "17:00"), to: at(1, "19:00") })

    expect(covering.map((event) => event.id)).toEqual(["e1"])
  })

  it("reads an event's end time and leaves out other people, other days and gaps without times", () => {
    expect(
      findCoveringEvents(chronology, "scene-a", { who: "sora-id", from: at(1, "16:00"), to: at(1, "16:30") }).map((event) => event.id)
    ).toEqual(["e2"])
    expect(findCoveringEvents(chronology, "scene-a", { who: "hana-id", from: at(1, "17:00"), to: at(1, "19:00") })).toEqual([])
    expect(findCoveringEvents(chronology, "scene-a", { who: "jun-id", from: at(1, "10:00"), to: at(1, "12:00") })).toEqual([])
    expect(findCoveringEvents(chronology, "scene-a", { who: "jun-id", from: at(1, "17:00") })).toEqual([])
    expect(findCoveringEvents(chronology, "scene-past", { who: "jun-id", from: at(1, "17:00"), to: at(1, "19:00") })).toEqual([])
    expect(findCoveringEvents(undefined, "scene-a", { who: "jun-id", from: at(1, "17:00"), to: at(1, "19:00") })).toEqual([])
  })

  it("counts a secret event as covering the gap", () => {
    const covering = findCoveringEvents(chronology, "scene-a", { who: "jun-id", from: at(1, "21:00"), to: at(1, "22:00") })

    expect(covering.map((event) => event.id)).toEqual(["e3"])
  })
})

describe("listToldDayEvents (#339)", () => {
  it("lists only the day's events of the cast that may be told", () => {
    const told = listToldDayEvents(chronology, readingOrder, "scene-a", ["jun-id", "hana-id"])

    expect(told.map((event) => event.id)).toEqual(["e1", "e5"])
    expect(listToldDayEvents(chronology, readingOrder, "scene-unplaced", ["jun-id"])).toEqual([])
  })

  it("tells a secret after the scene that reveals it, and a told secret only with someone who knows it", () => {
    const placedLater: StoryChronology = {
      ...chronology,
      scenes: [...chronology.scenes, { scene: "scene-b", day: 3, from: "author" }]
    }

    expect(listToldDayEvents(placedLater, readingOrder, "scene-b", ["jun-id"]).map((event) => event.id)).toEqual([
      "e1",
      "e3",
      "e6"
    ])
    expect(listToldDayEvents(chronology, readingOrder, "scene-a", ["jun-id", "sora-id"]).map((event) => event.id)).toEqual([
      "e1",
      "e2",
      "e6"
    ])
    expect(listToldDayEvents(chronology, readingOrder, "scene-a", ["jun-id"]).map((event) => event.id)).toEqual(["e1"])
  })
})

describe("tellOffscreen (#339)", () => {
  const beats: SceneBeat[] = [
    { text: "하나와 준이 항구에서 헤어진다.", cast: ["hana", "jun"] },
    {
      text: "하나가 혼자 등대에 오른다.",
      cast: ["hana"],
      offscreen: [{ who: "jun", place: "시장", doing: "생선을 산다", known: 3, from: "agent" }]
    },
    { text: "준이 보낸 문자가 온다.", cast: ["hana"] },
    { text: "둘이 시장에서 다시 만난다.", cast: ["hana", "jun"] }
  ]
  const name = (ref: string): string => ({ hana: "하나", jun: "준" })[ref] ?? ref

  it("puts the entry on its first beat and the learning on the beat the point-of-view character learns it", () => {
    const telling = tellOffscreen(beats, name)

    expect(telling.hasOffscreen).toBe(true)
    expect(telling.linesAt(0)).toEqual([])
    expect(telling.linesAt(1)).toEqual(["(화면 밖: 준 — 시장에서 생선을 산다 · 시점 인물은 아직 모름)"])
    expect(telling.linesAt(2)).toEqual(["(시점 인물이 여기서 알게 됨: 준 — 생선을 산다)"])
  })

  it("writes one fact line per entry for the continuity check", () => {
    expect(tellOffscreen(beats, name).listForCheck()).toEqual([
      "화면 밖 준: «하나가 혼자 등대에 오른다.»부터 «둘이 시장에서 다시 만난다.» 전까지 장면에 없음 — 시장에서 생선을 산다 · 시점 인물은 «준이 보낸 문자가 온다.»에서 알게 됨"
    ])
  })

  it("says nothing for scenes without entries", () => {
    const telling = tellOffscreen(["비가 온다.", { text: "그친다.", cast: ["hana"] }], name)

    expect(telling.hasOffscreen).toBe(false)
    expect(telling.linesAt(0)).toEqual([])
    expect(telling.listForCheck()).toEqual([])
  })
})
