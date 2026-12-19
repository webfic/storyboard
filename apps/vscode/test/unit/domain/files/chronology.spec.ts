import { describe, expect, it } from "vitest"

import {
  arrangeChronology,
  describeChronologyRowTime,
  findChronologyIssues,
  removeSceneFromChronology,
  type ChronologyFinding,
  type ChronologyRemoval,
  type ChronologySceneSketch,
  type ChronologyTable,
} from "@storyboard/story-chronology"
import { removeCardFromChronology } from "../../../../../../packages/story-chronology/src/rules/chronologyEdits"
import {
  describeChronologyWhen,
  parseStoryChronology,
  readChronologyWhen,
  serializeStoryChronology,
  type ChronologyWhenReading,
  type StoryChronology,
} from "@storyboard/story-format"

const arrival: string = "9d41b2c3-4d5e-4f6a-8b7c-1d2e3f4a5b6c"
const market: string = "c2e8a1b4-9d7c-4e3f-a2b1-0c9d8e7f6a5b"
const letterScene: string = "4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b"
const hana: string = "e1f0a2b3-c4d5-4e6f-8a7b-9c0d1e2f3a4b"
const jun: string = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"
const shop: string = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"
const station: string = "c3d4e5f6-a7b8-4c9d-8e0f-2a3b4c5d6e7f"

const chronologyText: string = `dayOne: 하나가 고향역에 내린 날
date: '2031-03-02'
scenes:
  - scene: ${arrival}
    day: 1
    from: author
  - scene: ${letterScene}
    before:
      years: 7
    aside: past
    from: author
events:
  - id: letter
    when:
      before:
        years: 7
    what: 준이 하나에게 온 편지를 숨긴다.
    who:
      - ${jun}
    place: ${shop}
    learns:
      - who: ${hana}
        scene: ${market}
    reveal: ${market}
    from: author
  - id: post-office
    when:
      day: 2
      part: morning
    what: 준이 우체국에 다녀온다.
    who:
      - ${jun}
    from: agent
`

function sketch(id: string, order: number, overrides: Partial<ChronologySceneSketch> = {}): ChronologySceneSketch {
  return { id, order, stem: `00${order}-scene`, title: `씬 ${order}`, cast: [], anchors: [], beats: [], ...overrides }
}

describe("chronology file", () => {
  it("reads scenes and events and writes the same bytes back", () => {
    const chronology: StoryChronology = parseStoryChronology(chronologyText, "chronology.yaml")

    expect(chronology.scenes.map(({ scene }) => scene)).toEqual([arrival, letterScene])
    expect(chronology.events[1]?.when).toEqual({ day: 2, part: "morning" })
    expect(serializeStoryChronology(chronology)).toBe(chronologyText)
  })

  it("reads an empty file as a work with nothing placed yet", () => {
    expect(parseStoryChronology("", "chronology.yaml")).toEqual({ scenes: [], events: [] })
  })

  it("reads a date written without quotes as text", () => {
    expect(parseStoryChronology("date: 2031-03-02\n", "chronology.yaml").date).toBe("2031-03-02")
  })

  it.each([
    ["both a day and a time before", `scenes:\n  - {scene: ${arrival}, day: 1, before: {years: 1}, from: author}\n`],
    ["neither a day nor a time before", `scenes:\n  - {scene: ${arrival}, from: author}\n`],
    ["the same scene twice", `scenes:\n  - {scene: ${arrival}, day: 1, from: author}\n  - {scene: ${arrival}, day: 2, from: author}\n`],
    ["the same event id twice", "events:\n  - {id: a, when: {day: 1}, what: x, from: author}\n  - {id: a, when: {day: 2}, what: y, from: author}\n"],
    ["a date that does not exist", "date: '2031-02-30'\n"],
    ["a field it does not know", "season: spring\n"],
    ["a line made by something other than the author or an agent", `scenes:\n  - {scene: ${arrival}, day: 1, from: derived}\n`],
  ])("refuses %s", (_label: string, text: string) => {
    expect(() => parseStoryChronology(text, "chronology.yaml")).toThrow(/chronology\.yaml 의 형식이 올바르지 않습니다/)
  })
})

describe("chronology times", () => {
  it.each([
    ["3", { day: 3 }],
    ["3일째 아침", { day: 3, part: "morning" }],
    ["2일째 오후 3시 40분", { day: 2, clock: "15:40" }],
    ["7년 전", { before: { years: 7 } }],
    ["2년 3개월 전 저녁", { before: { years: 2, months: 3 }, part: "evening" }],
    ["2주 전", { before: { days: 14 } }],
    ["반년 전", { before: { months: 6 } }],
    ["1년 반 전", { before: { years: 1, months: 6 } }],
    ["일 년 반 전 저녁", { before: { years: 1, months: 6 }, part: "evening" }],
    ["한 달 반 전", { before: { months: 1, days: 15 } }],
    ["십 년 전", { before: { years: 10 } }],
    ["이십오 년 전", { before: { years: 25 } }],
    ["한 달 전", { before: { months: 1 } }],
    ["두 달 전", { before: { months: 2 } }],
    ["석 달 전", { before: { months: 3 } }],
    ["열두 달 전", { before: { months: 12 } }],
    ["스무 해 전", { before: { years: 20 } }],
    ["사흘 전", { before: { days: 3 } }],
    ["보름 전", { before: { days: 15 } }],
    ["일주일 전", { before: { days: 7 } }],
    ["십일 전", { before: { days: 10 } }],
  ])("reads «%s»", (text: string, when: object) => {
    const reading: ChronologyWhenReading = readChronologyWhen(text)

    expect(reading).toEqual({ ok: true, when })
  })

  it("asks for the day when only a time of day is given", () => {
    const reading: ChronologyWhenReading = readChronologyWhen("아침")

    expect(reading.ok).toBe(false)
  })

  it.each(["이야기 시작 전", "며칠 전", "어린 시절"])("names the forms it reads when «%s» gives no length", (text: string) => {
    const reading: ChronologyWhenReading = readChronologyWhen(text)

    expect(reading).toEqual({
      ok: false,
      problem: `몇째 날인지(«3일째») 또는 얼마나 전인지(«7년 전», «6달 전», «반년 전», «사흘 전») 적어 주세요: ${text}`,
    })
  })

  it("does not keep words it cannot read as a time", () => {
    const reading: ChronologyWhenReading = readChronologyWhen("3일째 장날")

    expect(reading).toEqual({ ok: false, problem: "때로 읽지 못한 말이 있습니다: 장날 (계절이나 덧말은 사건의 글에 적어 주세요)" })
  })

  it("counts days from day one and shows the date only when the work has one", () => {
    expect(describeChronologyWhen({ day: 3, part: "morning" })).toBe("3일째 아침")
    expect(describeChronologyWhen({ day: 3, clock: "15:40" }, "2031-02-27")).toBe("2031-03-01 (3일째) 오후 3시 40분")
    expect(describeChronologyWhen({ before: { years: 7 } }, "2031-02-27")).toBe("7년 전")
  })
})

describe("chronology table", () => {
  it("puts what happened before day one first and lists the scenes not placed yet", () => {
    const chronology: StoryChronology = parseStoryChronology(chronologyText, "chronology.yaml")
    const table: ChronologyTable = arrangeChronology(chronology, [
      sketch(arrival, 1, { cast: [hana], anchors: [{ kind: "start", day: 1, part: "evening", from: "author" }] }),
      sketch(market, 2),
      sketch(letterScene, 3, { cast: [jun] }),
    ])

    expect(table.rows.map(({ kind, id }) => `${kind}:${id}`)).toEqual([
      `scene:${letterScene}`,
      "event:letter",
      `scene:${arrival}`,
      "event:post-office",
    ])
    expect(table.rows[2]?.when).toEqual({ day: 1, part: "evening" })
    expect(table.unplaced.map(({ id }) => id)).toEqual([market])
  })

  it("says a scene's time is unknown only on a day that also has timed rows, which it follows", () => {
    const chronology: StoryChronology = parseStoryChronology(
      [
        "scenes:",
        `  - scene: ${arrival}`,
        "    day: 1",
        "    from: author",
        `  - scene: ${market}`,
        "    day: 2",
        "    from: author",
        "events:",
        "  - id: lamp",
        "    when:",
        "      day: 1",
        "      part: night",
        "    what: 노인이 등대의 불을 바꾼다.",
        "    from: author",
        ""
      ].join("\n"),
      "chronology.yaml"
    )
    const table: ChronologyTable = arrangeChronology(chronology, [sketch(arrival, 1), sketch(market, 2)])

    expect(table.rows.map((row) => `${row.id}:${describeChronologyRowTime(row, table.rows)}`)).toEqual([
      "lamp:밤",
      `${arrival}:때 모름`,
      `${market}:`
    ])
  })
})

describe("chronology checks", () => {
  const placed: StoryChronology = {
    scenes: [{ scene: arrival, day: 2, from: "author" }],
    events: [{ id: "errand", when: { day: 2, clock: "09:00", until: "10:00" }, what: "심부름", who: [jun], place: shop, from: "agent" }],
  }
  const cards: Pick<Parameters<typeof findChronologyIssues>[0], "characters" | "backgrounds"> = {
    characters: new Set([hana, jun]),
    backgrounds: new Set([shop, station]),
  }

  function check(chronology: StoryChronology, scenes: readonly ChronologySceneSketch[]): readonly ChronologyFinding[] {
    return findChronologyIssues({ chronology, scenes, ...cards })
  }

  it("finds a character at two places at the same clock time", () => {
    const scene: ChronologySceneSketch = sketch(arrival, 1, {
      beats: [{ text: "준이 역에 있다", cast: [jun], place: station, time: { day: 1, clock: "09:30", from: "author" } }],
    })

    expect(check(placed, [scene]).map(({ kind }) => kind)).toEqual(["two-places"])
  })

  it("only asks to look when the two places share a part of the day", () => {
    const scene: ChronologySceneSketch = sketch(arrival, 1, {
      beats: [{ text: "준이 역에 있다", cast: [jun], place: station, time: { day: 1, part: "forenoon", from: "author" } }],
    })

    expect(check(placed, [scene]).map(({ kind }) => kind)).toEqual(["two-places-in-part"])
  })

  it("leaves a beat of the next day and a flashback beat alone", () => {
    const scene: ChronologySceneSketch = sketch(arrival, 1, {
      beats: [
        { text: "다음 날", cast: [jun], place: station, time: { day: 2, clock: "09:30", from: "author" } },
        { text: "회상", cast: [jun], place: station, time: { day: 1, clock: "09:30", from: "author" }, aside: "past" },
      ],
    })

    expect(check(placed, [scene])).toEqual([])
  })

  it("finds a scene on an earlier day than the scene before it unless it is marked as a flashback", () => {
    const chronology: StoryChronology = {
      scenes: [
        { scene: arrival, day: 3, from: "author" },
        { scene: market, day: 1, from: "author" },
        { scene: letterScene, before: { years: 7 }, aside: "past", from: "author" },
      ],
      events: [],
    }

    expect(check(chronology, [sketch(arrival, 1), sketch(market, 2), sketch(letterScene, 3)])).toEqual([
      { kind: "earlier-scene", scene: market, previous: arrival },
    ])
  })

  it("finds a learner who is not in the scene and ids the work does not have", () => {
    const stranger: string = "f0e1d2c3-b4a5-4968-8776-655443322110"
    const chronology: StoryChronology = {
      scenes: [{ scene: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", day: 1, from: "author" }],
      events: [{
        id: "letter",
        when: { before: { years: 7 } },
        what: "편지",
        who: [jun, stranger],
        place: "d4e5f6a7-b8c9-4d0e-8f1a-3b4c5d6e7f8a",
        learns: [{ who: hana, scene: market }],
        reveal: letterScene,
        from: "author",
      }],
    }

    expect(check(chronology, [sketch(market, 1, { cast: [jun] })]).map(({ kind }) => kind)).toEqual([
      "unknown-scene",
      "unknown-scene",
      "learner-absent",
      "unknown-character",
      "unknown-place",
    ])
  })
})

describe("chronology edits that follow removals", () => {
  const chronology: StoryChronology = parseStoryChronology(chronologyText, "chronology.yaml")

  it("drops a removed card from who, place and learns, and names the events it touched", () => {
    const withoutJun: ChronologyRemoval | undefined = removeCardFromChronology(chronology, jun)
    const withoutShop: ChronologyRemoval | undefined = removeCardFromChronology(chronology, shop)

    expect(withoutJun?.events).toEqual(["letter", "post-office"])
    expect(withoutJun?.chronology.events.map((event) => event.who)).toEqual([undefined, undefined])
    expect(withoutShop?.chronology.events[0]?.place).toBeUndefined()
    expect(removeCardFromChronology(chronology, hana)?.chronology.events[0]?.learns).toBeUndefined()
    expect(removeCardFromChronology(chronology, station)).toBeUndefined()
  })

  it("moves what a removed scene revealed to the next scene, or the one before when it was last", () => {
    const next: ChronologyRemoval | undefined = removeSceneFromChronology(chronology, market, { next: arrival })
    const last: ChronologyRemoval | undefined = removeSceneFromChronology(chronology, market, { previous: letterScene })

    expect(next?.events).toEqual(["letter"])
    expect(next?.chronology.events[0]).toMatchObject({ reveal: arrival, learns: [{ who: hana, scene: arrival }] })
    expect(last?.chronology.events[0]?.reveal).toBe(letterScene)
  })

  it("drops the placement of a removed scene and leaves a chronology it does not touch alone", () => {
    const removal: ChronologyRemoval | undefined = removeSceneFromChronology(chronology, arrival, { next: market })

    expect(removal?.events).toEqual([])
    expect(removal?.chronology.scenes.map(({ scene }) => scene)).toEqual([letterScene])
    expect(removeSceneFromChronology(chronology, station, { next: market })).toBeUndefined()
  })
})
