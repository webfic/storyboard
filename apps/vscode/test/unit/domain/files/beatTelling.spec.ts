import { describe, expect, it } from "vitest"

import { BeatTelling, tellOpeningTime, type SceneBeat } from "@storyboard/story-format"
import { timedBeats, type WrittenBeat } from "../../support/timedBeats"

const beat = (time?: string, extra: Partial<Exclude<WrittenBeat, string>> = {}): WrittenBeat => ({
  text: "일", ...(time === undefined ? {} : { time }), ...extra,
})
const telling = (...beats: WrittenBeat[]): BeatTelling => new BeatTelling(timedBeats(beats), { jumpMinutes: 60 })
const told = (...beats: WrittenBeat[]): (string | undefined)[] => telling(...beats).listToldBeats().map(({ told: words }) => words)
const byAgent = (beats: SceneBeat[]): SceneBeat[] =>
  beats.map((each) => (typeof each === "string" || each.time === undefined ? each : { ...each, time: { ...each.time, from: "agent" } }))

describe("BeatTelling (#333)", () => {
  it("tells the opening point once and then only the gap from the event before", () => {
    expect(told(beat("오후 4시"), beat("오후 4시 20분"), beat("오후 4시 20분"), beat("오후 4시 30분"))).toEqual([
      "오후 4시", "20분 뒤", "앞 사건과 같은 때", "10분 뒤",
    ])
  })

  it("names the clock again only where the scene jumps, with the gap rounded", () => {
    expect(told(beat("아침 8시"), beat("오전 9시 25분"), beat("낮 12시 50분"), beat("밤 11시"))).toEqual([
      "아침 8시", "1시간 반쯤 뒤, 오전 9시 25분", "3시간 반쯤 뒤, 낮 12시 50분", "10시간쯤 뒤, 밤 11시",
    ])
  })

  it("gives a clock the agent made up as a part of the day", () => {
    const beats: SceneBeat[] = byAgent(timedBeats([beat("오후 4시"), beat("오후 4시 20분"), beat("밤 10시 10분")]))

    expect(new BeatTelling(beats, { jumpMinutes: 60 }).listToldBeats().map(({ told: words }) => words)).toEqual([
      "오후", "20분 뒤", "6시간쯤 뒤, 밤",
    ])
    expect(tellOpeningTime({ day: 1, clock: "16:00", from: "agent" })).toBe("오후")
    expect(tellOpeningTime({ day: 1, clock: "19:05", from: "agent" })).toBe("저녁")
    expect(tellOpeningTime({ day: 1, clock: "16:00", from: "author" })).toBe("오후 4시")
  })

  it("counts a long gap over midnight in days, and a short one in hours", () => {
    expect(told(beat("밤 11시"), beat("다음 날 오전 10시"))[1]).toBe("다음 날, 오전 10시")
    expect(told(beat("밤 11시"), beat("새벽 2시"))[1]).toBe("3시간쯤 뒤, 새벽 2시")
    expect(told(beat("저녁"), beat("다음 날 아침"))[1]).toBe("다음 날, 아침")
  })

  it("says which event a gap is measured from when an untimed event lies between", () => {
    expect(told(beat("오후 4시"), beat(), beat("오후 4시 20분"))).toEqual(["오후 4시", undefined, "시각이 적힌 앞 사건에서 20분 뒤"])
  })

  it("tells a flashback apart and measures the return from before it", () => {
    expect(
      told(
        beat("오전 11시 23분"),
        beat("칠 년 전 늦겨울 오후 5시 40분", { aside: "past" }),
        beat("칠 년 전 늦겨울 오후 5시 48분", { aside: "past" }),
        beat("오전 11시 31분"),
      ),
    ).toEqual(["오전 11시 23분", "회상, 칠 년 전 늦겨울, 오후 5시 40분", "회상 속, 8분 뒤", "회상에서 돌아옴, 회상 앞 사건에서 8분 뒤"])
  })

  it("tells a passage elsewhere at the same time without its clock", () => {
    expect(
      told(
        beat("오후 2시 반"),
        beat("오후 2시 41분"),
        beat("오후 2시 반", { aside: "meanwhile" }),
        beat("오후 2시 36분", { aside: "meanwhile" }),
        beat("오후 2시 50분"),
      ).slice(2),
    ).toEqual(["앞 대목과 같은 때 다른 곳", "6분 뒤", "앞의 흐름으로 돌아옴, 갈라지기 전 사건에서 9분 뒤"])
  })

  it("claims no gap for a beat whose note reads like an unmarked flashback", () => {
    expect(told(beat("오전 11시 23분"), beat("칠 년 전 늦겨울 오후 5시 40분"))[1]).toBe("오후 5시 40분, 칠 년 전 늦겨울")
  })

  it("tells a passage by how it opens and how long it takes", () => {
    const beats: BeatTelling = telling(beat("아침 7시"), beat("아침 7시 13분"), beat("오후 4시"), beat("오후 4시 5분"), beat("오후 4시 20분"))

    expect(beats.tellPassage([0, 1])).toBe("아침 7시, 13분 동안")
    expect(beats.tellPassage([2, 3, 4])).toBe("9시간쯤 뒤, 오후 4시, 20분 동안")
    expect(beats.tellPassage([])).toBeUndefined()
  })

  it("lists the asides a scene has, each once", () => {
    expect(telling(beat("아침"), beat("낮", { aside: "past" }), beat("낮", { aside: "past" })).listAsides()).toEqual(["past"])
    expect(telling(beat("아침")).listAsides()).toEqual([])
  })
})
