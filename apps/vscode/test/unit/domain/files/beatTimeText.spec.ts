import { describe, expect, it } from "vitest"

import { beatTimeSchema, offscreenEntrySchema, sceneAnchorSchema, type BeatTime } from "../../../../../../packages/story-format/src/element/beatTime"
import { describeBeatTime, readBeatTime } from "@storyboard/story-format"

const read = (text: string, previous?: BeatTime): Omit<BeatTime, "from"> => {
  const { from: _from, ...value } = readBeatTime(text, { from: "author", ...(previous === undefined ? {} : { previous }) })
  return value
}
const clock = (value: string, day: number = 1): BeatTime => ({ day, clock: value, from: "author" })

describe("readBeatTime (#333)", () => {
  it.each<[string, Omit<BeatTime, "from" | "day">]>([
    ["오전 9시 10분", { clock: "09:10" }],
    ["저녁 8시 반", { clock: "20:30" }],
    ["15:20", { clock: "15:20" }],
    ["밤 12시", { clock: "00:00" }],
    ["낮 12시", { clock: "12:00" }],
    ["오후 12시 50분", { clock: "12:50" }],
    ["자정", { clock: "00:00" }],
    ["정오", { clock: "12:00" }],
    ["오후 열한 시", { clock: "23:00" }],
    ["아침", { part: "morning" }],
    ["방과 후", { part: "afternoon", note: "방과 후" }],
    ["아침 6시, 등교 전", { clock: "06:00", note: "등교 전" }],
    ["해 질 녘, 오후 6시 반", { clock: "18:30", note: "해 질 녘" }],
    ["오후 3시쯤", { clock: "15:00", note: "무렵" }],
    ["오전부터 오후까지, 경과", { part: "forenoon", until: "afternoon", note: "경과" }],
    ["오후 2시부터 4시까지", { clock: "14:00", until: "16:00" }],
    ["수업 동안", { note: "수업 동안" }],
  ])("reads %s", (text, expected) => {
    expect(read(text)).toEqual({ day: 1, ...expected })
  })

  it("counts the day inside the scene from the beat before", () => {
    expect(read("다음 날 오전 9시", clock("22:00"))).toEqual({ day: 2, clock: "09:00" })
    expect(read("3일 뒤 아침", clock("22:00", 2))).toEqual({ day: 5, part: "morning" })
    expect(read("며칠 뒤", clock("22:00"))).toEqual({ day: 4, note: "며칠 뒤" })
    expect(read("오후 4시", clock("15:00", 3))).toEqual({ day: 3, clock: "16:00" })
  })

  it("takes a numbered day as it is, so its own description reads back (#333)", () => {
    expect(read("2일째 오전 9시", clock("22:00"))).toEqual({ day: 2, clock: "09:00" })
    expect(read("1일째 밤 11시", clock("09:00", 3))).toEqual({ day: 1, clock: "23:00" })
    expect(read("2일째 새벽 1시", clock("23:00", 1))).toEqual({ day: 2, clock: "01:00" })
  })

  it("moves to the next day past midnight, and not when an early hour stays early", () => {
    expect(read("새벽 1시", clock("23:45"))).toEqual({ day: 2, clock: "01:00" })
    expect(read("밤 12시", clock("12:00"))).toEqual({ day: 2, clock: "00:00" })
    expect(read("새벽", clock("22:00"))).toEqual({ day: 2, part: "dawn" })
    expect(read("밤 1시", clock("00:30", 2))).toEqual({ day: 2, clock: "01:00" })
    expect(read("새벽 5시", clock("09:00"))).toEqual({ day: 1, clock: "05:00" })
  })
})

describe("describeBeatTime (#333)", () => {
  it.each([
    "새벽 1시", "아침 7시 20분", "오전 9시 10분", "낮 12시", "오후 4시, 방과 후", "오후 7시 반",
    "저녁 8시 45분", "밤 10시", "밤 12시", "아침", "수업 동안", "오전부터 오후까지, 경과",
  ])("gives %s back as it was written", (text) => {
    expect(describeBeatTime(readBeatTime(text, { from: "author" }))).toBe(text)
  })

  it("names the day from the second day on", () => {
    expect(describeBeatTime(clock("09:00", 2))).toBe("2일째 오전 9시")
  })
})

describe("time, off-screen and anchor values (#333, #330)", () => {
  it("refuses a time without any content, with two starting points, or with a clock that does not exist", () => {
    expect(beatTimeSchema.safeParse({ day: 1, clock: "15:40", from: "author" }).success).toBe(true)
    expect(beatTimeSchema.safeParse({ day: 1, from: "author" }).success).toBe(false)
    expect(beatTimeSchema.safeParse({ day: 1, clock: "15:40", part: "noon", from: "author" }).success).toBe(false)
    expect(beatTimeSchema.safeParse({ day: 1, clock: "24:10", from: "author" }).success).toBe(false)
    expect(beatTimeSchema.safeParse({ day: 0, clock: "15:40", from: "author" }).success).toBe(false)
    expect(beatTimeSchema.safeParse({ day: 1, clock: "15:40", until: "나중", from: "author" }).success).toBe(false)
  })

  it("keeps who knows of an absence as yes, no or the beat that tells it", () => {
    const entry = { who: "jun", doing: "집에 돌아간다", from: "agent" }
    expect(offscreenEntrySchema.safeParse({ ...entry, known: false }).success).toBe(true)
    expect(offscreenEntrySchema.safeParse({ ...entry, known: 7 }).success).toBe(true)
    expect(offscreenEntrySchema.safeParse({ ...entry, known: 0 }).success).toBe(false)
    expect(offscreenEntrySchema.safeParse(entry).success).toBe(false)
  })

  it("asks an appointment to say what it is", () => {
    expect(sceneAnchorSchema.safeParse({ kind: "start", day: 1, clock: "16:00", from: "author" }).success).toBe(true)
    expect(sceneAnchorSchema.safeParse({ kind: "appointment", day: 1, clock: "19:00", from: "author" }).success).toBe(false)
    expect(sceneAnchorSchema.safeParse({ kind: "start", day: 1, from: "author" }).success).toBe(false)
  })
})
