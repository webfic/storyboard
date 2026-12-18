import { describe, expect, it } from "vitest"

import {
  carryAuthorBeatValues,
  describeSceneAnchor,
  findOpenSceneQuestions,
  hasAuthorBeatValues,
  knownAppointmentsOf,
  placeSceneStart,
  readSceneAnswer,
  removeSceneStart,
  type AuthorValueCarry,
  type KnownAppointment,
  type SceneAnchor,
  type SceneAnswerReading,
  type SceneBeat,
  type SceneQuestion,
  type StoryChronology,
} from "@storyboard/story-format"

function questionOf(id: SceneQuestion["id"]): SceneQuestion {
  const question: SceneQuestion | undefined = findOpenSceneQuestions({
    anchors: [],
    knownAppointments: [],
    hasNoAppointments: false,
  }).find((open) => open.id === id)
  if (question === undefined) {
    throw new Error(`no question ${id}`)
  }
  return question
}

const startQuestion: SceneQuestion = questionOf("start")
const appointmentsQuestion: SceneQuestion = questionOf("appointments")
const harbor: string = "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d"
const station: string = "6b7c8d9e-0f1a-4b2c-9d3e-4f5a6b7c8d9e"

function chronologyWith(events: StoryChronology["events"]): StoryChronology {
  return {
    scenes: [
      { scene: harbor, day: 2 },
      { scene: station, day: 3, aside: "회상" },
    ],
    events,
  }
}

describe("findOpenSceneQuestions", () => {
  it("asks both questions for a scene with nothing known", () => {
    const questions: readonly SceneQuestion[] = findOpenSceneQuestions({
      anchors: [],
      knownAppointments: [],
      hasNoAppointments: false,
    })

    expect(questions.map(({ id }) => id)).toEqual(["start", "appointments"])
  })

  it("takes the start from the scene's time text when it names a time of day", () => {
    const asked = (timeText: string): string[] =>
      findOpenSceneQuestions({ anchors: [], timeText, knownAppointments: [], hasNoAppointments: true }).map(({ id }) => id)

    expect(asked("늦은 오후")).toEqual([])
    expect(asked("오후 3시 40분")).toEqual([])
    expect(asked("봄")).toEqual(["start"])
  })

  it("does not ask for appointments the chronology, the card or an earlier answer already holds", () => {
    const appointment: SceneAnchor = { kind: "appointment", day: 1, clock: "16:00", what: "기차", from: "author" }
    const known: KnownAppointment = { day: 1, clock: "09:00", what: "면접" }
    const asked = (input: Partial<Parameters<typeof findOpenSceneQuestions>[0]>): string[] =>
      findOpenSceneQuestions({ anchors: [], timeText: "저녁", knownAppointments: [], hasNoAppointments: false, ...input }).map(
        ({ id }) => id,
      )

    expect(asked({})).toEqual(["appointments"])
    expect(asked({ anchors: [appointment] })).toEqual([])
    expect(asked({ knownAppointments: [known] })).toEqual([])
    expect(asked({ hasNoAppointments: true })).toEqual([])
  })
})

describe("readSceneAnswer", () => {
  it("turns a chosen time of day into a start anchor written by the author", () => {
    const reading: SceneAnswerReading = readSceneAnswer(startQuestion, { kind: "choice", index: 6 })

    expect(reading).toEqual({
      ok: true,
      anchors: [{ kind: "start", day: 1, part: "evening", from: "author" }],
      hasNoAppointments: false,
    })
  })

  it("reads a written start clock and refuses a start on another day", () => {
    expect(readSceneAnswer(startQuestion, { kind: "written", text: "오후 3시 40분" })).toMatchObject({
      ok: true,
      anchors: [{ kind: "start", day: 1, clock: "15:40" }],
    })

    const later: SceneAnswerReading = readSceneAnswer(startQuestion, { kind: "written", text: "2일째 아침" })
    expect(later.ok).toBe(false)
    expect(later.ok ? "" : later.problem).toContain("chronology place")

    const vague: SceneAnswerReading = readSceneAnswer(startQuestion, { kind: "written", text: "나중에" })
    expect(vague.ok).toBe(false)
  })

  it("reads several appointments split by semicolons, each with its time and what", () => {
    const reading: SceneAnswerReading = readSceneAnswer(appointmentsQuestion, {
      kind: "written",
      text: "오후 4시 기차; 2일째 아침 9시 면접",
    })

    expect(reading).toEqual({
      ok: true,
      anchors: [
        { kind: "appointment", day: 1, clock: "16:00", what: "기차", from: "author" },
        { kind: "appointment", day: 2, clock: "09:00", what: "면접", from: "author" },
      ],
      hasNoAppointments: false,
    })
  })

  it("asks again when an appointment has no time or no what", () => {
    const noWhat: SceneAnswerReading = readSceneAnswer(appointmentsQuestion, { kind: "written", text: "오후 4시" })
    const noTime: SceneAnswerReading = readSceneAnswer(appointmentsQuestion, { kind: "written", text: "기차" })

    expect(noWhat.ok ? "" : noWhat.problem).toContain("무엇인지")
    expect(noTime.ok ? "" : noTime.problem).toContain("때를 읽지 못했습니다")
  })

  it("remembers «none» for appointments and refuses a number out of range", () => {
    expect(readSceneAnswer(appointmentsQuestion, { kind: "choice", index: 1 })).toEqual({
      ok: true,
      anchors: [],
      hasNoAppointments: true,
    })
    expect(readSceneAnswer(appointmentsQuestion, { kind: "choice", index: 2 }).ok).toBe(false)
  })
})

describe("knownAppointmentsOf", () => {
  it("finds the cast's timed events on the day the scene is placed, as the scene's first day", () => {
    const chronology: StoryChronology = chronologyWith([
      { what: "기차", when: { day: 2, clock: "16:00" }, who: ["mina"] },
      { what: "편지", when: { day: 2 }, who: ["mina"] },
      { what: "시장", when: { day: 2, part: "morning" }, who: ["joon"] },
      { what: "면접", when: { day: 3, clock: "09:00" }, who: ["mina"] },
    ])

    expect(knownAppointmentsOf(chronology, harbor, ["mina"])).toEqual([{ day: 1, clock: "16:00", what: "기차" }])
  })

  it("finds nothing for an aside scene, an unplaced scene or a work without a chronology", () => {
    const chronology: StoryChronology = chronologyWith([{ what: "면접", when: { day: 3, clock: "09:00" }, who: ["mina"] }])

    expect(knownAppointmentsOf(chronology, station, ["mina"])).toEqual([])
    expect(knownAppointmentsOf(chronology, "7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f", ["mina"])).toEqual([])
    expect(knownAppointmentsOf(undefined, harbor, ["mina"])).toEqual([])
  })
})

describe("describeSceneAnchor", () => {
  it("writes the fixed times the way the plot prompt reads them", () => {
    expect(describeSceneAnchor({ kind: "start", day: 1, part: "evening", from: "author" })).toBe("시작 저녁")
    expect(describeSceneAnchor({ kind: "appointment", day: 1, clock: "16:00", what: "기차", from: "author" })).toBe(
      "약속 오후 4시 기차",
    )
    expect(describeSceneAnchor({ kind: "appointment", day: 2, clock: "09:00", what: "면접", from: "author" })).toBe(
      "약속 2일째 오전 9시 면접",
    )
  })
})

describe("carryAuthorBeatValues", () => {
  const previous: readonly SceneBeat[] = [
    { text: "옛 첫 비트", time: { day: 1, part: "afternoon", from: "agent" } },
    {
      text: "옛 기차 비트",
      time: { day: 1, clock: "16:00", from: "author" },
      offscreen: [{ who: "joon", doing: "가게를 본다", known: false, from: "author" }],
    },
  ]

  it("puts the author's time and offscreen entries on the fresh beat at that time", () => {
    const fresh: readonly SceneBeat[] = [
      { text: "새 첫 비트", time: { day: 1, part: "afternoon", from: "agent" } },
      {
        text: "새 기차 비트",
        time: { day: 1, part: "afternoon", from: "agent" },
        offscreen: [{ who: "joon", doing: "잔다", known: true, from: "agent" }],
      },
    ]

    const carry: AuthorValueCarry = carryAuthorBeatValues(previous, fresh)

    expect(carry).toEqual({
      ok: true,
      beats: [
        { text: "새 첫 비트", time: { day: 1, part: "afternoon", from: "agent" } },
        {
          text: "새 기차 비트",
          time: { day: 1, clock: "16:00", from: "author" },
          offscreen: [{ who: "joon", doing: "가게를 본다", known: false, from: "author" }],
        },
      ],
    })
  })

  it("prefers the fresh beat the model put at the same time over a nearer one", () => {
    const fresh: readonly SceneBeat[] = [
      { text: "새 하나", time: { day: 1, part: "afternoon", from: "agent" } },
      { text: "새 둘", time: { day: 1, part: "afternoon", from: "agent" } },
      { text: "새 셋", time: { day: 1, clock: "16:00", from: "agent" } },
    ]

    const carry: AuthorValueCarry = carryAuthorBeatValues(previous, fresh)

    expect(carry.ok ? carry.beats.map((beat) => (typeof beat === "string" ? beat : beat.time?.from)) : []).toEqual([
      "agent",
      "agent",
      "author",
    ])
  })

  it("never puts two author times on one fresh beat", () => {
    const twoTimes: readonly SceneBeat[] = [
      { text: "옛 하나", time: { day: 1, clock: "15:00", from: "author" } },
      { text: "옛 둘", time: { day: 1, clock: "15:30", from: "author" } },
    ]
    const oneBeat: readonly SceneBeat[] = [{ text: "새 하나", time: { day: 1, part: "afternoon", from: "agent" } }]

    expect(carryAuthorBeatValues(twoTimes, oneBeat)).toEqual({
      ok: false,
      unplaced: [{ beat: 2, text: "옛 둘", time: "오후 3시 반", offscreen: [] }],
    })
  })

  it("lists what it could not place instead of dropping it", () => {
    const fresh: readonly SceneBeat[] = [
      "새 비트 하나",
      { text: "새 밤 비트", time: { day: 1, part: "night", from: "agent" } },
    ]

    const carry: AuthorValueCarry = carryAuthorBeatValues(previous, fresh)

    expect(carry).toEqual({
      ok: false,
      unplaced: [{ beat: 2, text: "옛 기차 비트", time: "오후 4시", offscreen: ["joon: 가게를 본다"] }],
    })
  })

  it("knows when a scene has nothing of the author's to carry", () => {
    expect(hasAuthorBeatValues(previous)).toBe(true)
    expect(hasAuthorBeatValues(["비트", { text: "비트", time: { day: 1, part: "night", from: "agent" } }])).toBe(false)
  })
})

describe("placeSceneStart", () => {
  const start: SceneAnchor = { kind: "start", day: 1, part: "evening", from: "author" }

  it("gives the first beat the start the author chose", () => {
    expect(placeSceneStart(["첫 비트", "둘째 비트"], start)).toEqual([
      { text: "첫 비트", time: { day: 1, part: "evening", from: "author" } },
      "둘째 비트",
    ])
  })

  it("keeps a first beat that already starts then or that the author timed, and skips aside beats", () => {
    const already: readonly SceneBeat[] = [{ text: "첫 비트", time: { day: 1, clock: "19:30", from: "agent" } }]
    const authored: readonly SceneBeat[] = [{ text: "첫 비트", time: { day: 1, clock: "08:00", from: "author" } }]
    const aside: readonly SceneBeat[] = [{ text: "회상", aside: "flashback" }, "첫 비트"]

    expect(placeSceneStart(already, start)).toEqual(already)
    expect(placeSceneStart(authored, start)).toEqual(authored)
    expect(placeSceneStart(aside, start)).toEqual([
      { text: "회상", aside: "flashback" },
      { text: "첫 비트", time: { day: 1, part: "evening", from: "author" } },
    ])
    expect(placeSceneStart(["첫 비트"], undefined)).toEqual(["첫 비트"])
  })
})

describe("removeSceneStart", () => {
  const start: SceneAnchor = { kind: "start", day: 1, clock: "15:40", from: "author" }

  it("takes back the start it put on the first beat and keeps the rest of that beat", () => {
    const beats: readonly SceneBeat[] = [
      { text: "회상", aside: "past" },
      { text: "첫 비트", place: "항구", time: { day: 1, clock: "15:40", from: "author" } },
      { text: "둘째 비트", time: { day: 1, clock: "15:40", from: "author" } },
    ]

    expect(removeSceneStart(beats, start)).toEqual([
      { text: "회상", aside: "past" },
      { text: "첫 비트", place: "항구" },
      { text: "둘째 비트", time: { day: 1, clock: "15:40", from: "author" } },
    ])
  })

  it("leaves a first beat whose time is not that start", () => {
    expect(removeSceneStart([{ text: "첫 비트", time: { day: 1, clock: "15:40", from: "agent" } }], start)).toBeUndefined()
    expect(removeSceneStart([{ text: "첫 비트", time: { day: 1, clock: "16:00", from: "author" } }], start)).toBeUndefined()
    expect(removeSceneStart(["첫 비트"], start)).toBeUndefined()
  })
})
