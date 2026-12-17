import { describe, expect, it } from "vitest"

import type { OffscreenEntry, SceneBeat } from "@storyboard/story-format"
import { arrangeTimetable, findTimetableIssues, type BeatRelation, type TimetableIssue } from "../../../../../../packages/story-format/src/format/beatTimetable"
import { timedBeats, type WrittenBeat } from "../../support/timedBeats"

const rules = { jumpMinutes: 60 }
const beat = (time?: string, extra: Partial<Exclude<WrittenBeat, string>> = {}): WrittenBeat => ({
  text: "일", ...(time === undefined ? {} : { time }), ...extra,
})
const relations = (...beats: WrittenBeat[]): BeatRelation[] =>
  arrangeTimetable(timedBeats(beats), rules).map(({ relation }) => relation)

describe("arrangeTimetable (#333)", () => {
  it("measures each beat from the last beat that has a time", () => {
    expect(relations(beat("오후 4시"), beat("오후 4시 20분"), beat(), beat("오후 4시 20분"), beat("저녁 8시"))).toEqual([
      { kind: "first" },
      { kind: "later", after: 1, minutes: 20 },
      { kind: "unknown" },
      { kind: "same", after: 2 },
      { kind: "jump", after: 4, minutes: 220 },
    ])
  })

  it("measures from the end of a span, and takes a beat inside the span as the same time", () => {
    expect(relations(beat("오후 2시부터 4시까지"), beat("오후 4시 10분"))[1]).toEqual({ kind: "later", after: 1, minutes: 10 })
    expect(relations(beat("오후 2시부터 4시까지"), beat("오후 3시"))[1]).toEqual({ kind: "same", after: 1 })
  })

  it("says only what it can when one side is a part of the day", () => {
    expect(relations(beat("오후"), beat("오후 4시"))[1]).toEqual({ kind: "unknown" })
    expect(relations(beat("아침"), beat("오후"))[1]).toEqual({ kind: "jump", after: 1 })
    expect(relations(beat("저녁"), beat("아침"))[1]).toEqual({ kind: "back", after: 1 })
    expect(relations(beat("밤 11시"), beat("다음 날 오전"))[1]).toEqual({ kind: "jump", after: 1 })
  })

  it("measures across midnight and across days", () => {
    expect(relations(beat("밤 11시 50분"), beat("밤 12시 10분"))[1]).toEqual({ kind: "later", after: 1, minutes: 20 })
    expect(relations(beat("밤 10시"), beat("다음 날 밤 10시"))[1]).toEqual({ kind: "jump", after: 1, minutes: 1440 })
  })

  it("leaves a beat set apart out of the order, and measures the next one from the beat before it", () => {
    const list = [beat("오후 4시"), beat("오전 9시", { aside: "past" }), beat("오후 4시 10분")]

    expect(relations(...list)).toEqual([
      { kind: "first" },
      { kind: "aside", aside: "past" },
      { kind: "later", after: 1, minutes: 10 },
    ])
    expect(findTimetableIssues(arrangeTimetable(timedBeats(list), rules))).toEqual([])
  })

  it("measures the beats of one aside from each other, and starts over in the next one", () => {
    expect(
      relations(
        beat("오후 4시"),
        beat("오전 9시", { aside: "past" }),
        beat("오전 9시 8분", { aside: "past" }),
        beat("오후 4시", { aside: "meanwhile" }),
        beat("오후 4시 10분"),
      ).slice(1),
    ).toEqual([
      { kind: "aside", aside: "past" },
      { kind: "aside", aside: "past", inside: { kind: "later", after: 2, minutes: 8 } },
      { kind: "aside", aside: "meanwhile" },
      { kind: "later", after: 1, minutes: 10 },
    ])
  })

  it.each([
    ["칠 년 전 늦겨울 오후 5시", "past"],
    ["회상, 오전 9시", "past"],
    ["같은 시각 오후 4시", "meanwhile"],
  ])("lists a beat whose words read like an aside until it is marked: %s", (time, aside) => {
    const list = (extra: Partial<Exclude<WrittenBeat, string>>): readonly TimetableIssue[] =>
      findTimetableIssues(arrangeTimetable(timedBeats([beat("오후 4시"), beat(time, extra)]), rules))

    expect(list({})).toEqual([{ kind: "unmarked-aside", beat: 2, aside }])
    expect(list({ aside: "past" })).toEqual([])
  })

  it("lists a beat that goes back without a mark, and a beat without a time between beats that have one", () => {
    const timetable = arrangeTimetable(timedBeats([beat(), beat("오후 4시"), beat(), beat("오후 3시 반"), beat()]), rules)

    expect(findTimetableIssues(timetable)).toEqual([
      { kind: "missing-time", beat: 3 },
      { kind: "back-in-time", beat: 4, after: 2, minutes: 30 },
    ])
  })

  it("has nothing to report for a scene without times", () => {
    expect(findTimetableIssues(arrangeTimetable(["비가 온다.", { text: "그친다." }], rules))).toEqual([])
  })
})

describe("who is where (#330)", () => {
  const away: OffscreenEntry = { who: "jun", place: "집", doing: "옷을 갈아입는다", known: false, from: "agent" }
  const whereabouts = (beats: readonly SceneBeat[]): string[][] =>
    arrangeTimetable(beats, rules).map(({ presences }) =>
      presences.map(({ who, place, offscreen }) => `${who}@${place ?? "?"}${offscreen === undefined ? "" : ` since ${offscreen.sinceBeat}`}`),
    )

  it("keeps an absence until the character is back or has another one", () => {
    expect(
      whereabouts([
        { text: "a", cast: ["hana", "jun"], place: "항구" },
        { text: "b", cast: ["hana"], place: "등대", offscreen: [away] },
        "c",
        { text: "d", cast: ["hana"], place: "등대", offscreen: [{ ...away, place: "버스", doing: "돌아온다" }] },
        { text: "e", cast: ["jun"], place: "시장" },
        { text: "f", cast: ["hana"], place: "시장" },
      ]),
    ).toEqual([
      ["hana@항구", "jun@항구"],
      ["hana@등대", "jun@집 since 2"],
      ["jun@집 since 2"],
      ["hana@등대", "jun@버스 since 4"],
      ["jun@시장"],
      ["hana@시장"],
    ])
  })
})
