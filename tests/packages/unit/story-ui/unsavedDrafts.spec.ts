import { describe, expect, it, vi } from "vitest"

import { UnsavedDrafts } from "../../../../packages/story-ui/src/lib/unsavedDrafts"
import { AnsweringTransport, type RpcAnswer } from "../../stubs/screenTransport"

const scene = { stem: "001-return", slug: "return", title: "귀항" }

function draftsTransport(save: RpcAnswer): AnsweringTransport {
  return new AnsweringTransport({
    "drafts.read": () => ({ exists: true, body: "파일에 있는 글", warnings: [] }),
    "drafts.save": save,
  })
}

function savedBodies(transport: AnsweringTransport): unknown[] {
  return transport.requests.filter((request) => request.method === "drafts.save").map((request) => request.payload.body)
}

describe("UnsavedDrafts", () => {
  it("saves the kept text and then reads the file again", async () => {
    const transport = draftsTransport(() => ({ status: "saved" }))
    const drafts = new UnsavedDrafts(transport)

    drafts.keep(scene, "고친 글")
    expect(drafts.stateOf(scene.stem)).toBe("waiting")
    expect(await drafts.save(scene.stem)).toBe(true)

    expect(drafts.stateOf(scene.stem)).toBe("saved")
    expect(savedBodies(transport)).toEqual(["고친 글"])
    expect(await drafts.read(scene.stem)).toEqual({ exists: true, body: "파일에 있는 글" })
    expect(drafts.stateOf(scene.stem)).toBe("idle")
  })

  it("stops saying the text is saved when the file can no longer be read", async () => {
    const transport = new AnsweringTransport({
      "drafts.read": (): never => {
        throw new Error("초안 머리글이 깨졌습니다")
      },
      "drafts.save": (): unknown => ({ status: "saved" }),
    })
    const drafts = new UnsavedDrafts(transport)
    drafts.keep(scene, "고친 글")
    await drafts.save(scene.stem)

    await expect(drafts.read(scene.stem)).rejects.toThrow("초안 머리글이 깨졌습니다")

    expect(drafts.stateOf(scene.stem)).toBe("idle")
  })

  it("sends nothing when there is no unsaved text", async () => {
    const transport = draftsTransport(() => ({ status: "saved" }))

    expect(await new UnsavedDrafts(transport).save(scene.stem)).toBe(true)

    expect(savedBodies(transport)).toEqual([])
  })

  it("keeps the text and says why when saving fails, until a later save works", async () => {
    let isDiskFull = true
    const drafts = new UnsavedDrafts(
      draftsTransport(() => {
        if (isDiskFull) {
          throw new Error("디스크가 가득 찼습니다")
        }
        return { status: "saved" }
      })
    )
    const changed = vi.fn()
    drafts.subscribe(changed)

    drafts.keep(scene, "고친 글")
    expect(await drafts.save(scene.stem)).toBe(false)

    expect(drafts.stateOf(scene.stem)).toBe("failed")
    expect(drafts.failedSaves()).toEqual([
      { stem: "001-return", title: "귀항", reason: expect.stringContaining("디스크가 가득 찼습니다") },
    ])
    expect(await drafts.read(scene.stem)).toEqual({ exists: true, body: "고친 글" })

    isDiskFull = false
    expect(await drafts.save(scene.stem)).toBe(true)
    expect(drafts.failedSaves()).toEqual([])
    expect(changed).toHaveBeenCalled()
  })

  it("treats a save that found no scene as a failure", async () => {
    const drafts = new UnsavedDrafts(draftsTransport(() => ({ status: "missing" })))

    drafts.keep(scene, "손으로 쓴 첫 글")

    expect(await drafts.save(scene.stem)).toBe(false)
    expect(drafts.failedSaves()[0]?.reason).toBe("이 씬을 작품에서 찾지 못했습니다.")
    expect(await drafts.read(scene.stem)).toEqual({ exists: true, body: "손으로 쓴 첫 글" })
  })

  it("sends one save at a time so the newest text is written last", async () => {
    const finishSave: (() => void)[] = []
    const transport = draftsTransport(
      () => new Promise((resolve) => finishSave.push(() => resolve({ status: "saved" })))
    )
    const drafts = new UnsavedDrafts(transport)

    drafts.keep(scene, "첫 문장")
    const firstSave = drafts.save(scene.stem)
    await vi.waitFor(() => expect(finishSave).toHaveLength(1))
    drafts.keep(scene, "첫 문장과 둘째 문장")
    const secondSave = drafts.save(scene.stem)

    expect(savedBodies(transport)).toEqual(["첫 문장"])
    finishSave[0]?.()
    expect(await firstSave).toBe(false)
    await vi.waitFor(() => expect(finishSave).toHaveLength(2))
    finishSave[1]?.()

    expect(await secondSave).toBe(true)
    expect(savedBodies(transport)).toEqual(["첫 문장", "첫 문장과 둘째 문장"])
  })

  it("saves the text of every scene at once and says whether any is left", async () => {
    const transport = draftsTransport((payload) => {
      if (payload.sceneStem === "002-key") {
        throw new Error("디스크가 가득 찼습니다")
      }
      return { status: "saved" }
    })
    const drafts = new UnsavedDrafts(transport)
    expect(await drafts.saveAll()).toBe(true)

    drafts.keep(scene, "고친 글")
    expect(await drafts.saveAll()).toBe(true)

    drafts.keep(scene, "또 고친 글")
    drafts.keep({ stem: "002-key", slug: "key", title: "등대의 열쇠" }, "저장되지 않는 글")
    expect(await drafts.saveAll()).toBe(false)
    expect(savedBodies(transport)).toEqual(["고친 글", "또 고친 글", "저장되지 않는 글"])
  })

  it("waits for a running save before it reads the same scene", async () => {
    let finishSave: () => void = () => undefined
    const transport = draftsTransport(
      () => new Promise((resolve) => (finishSave = (): void => resolve({ status: "saved" })))
    )
    const drafts = new UnsavedDrafts(transport)

    drafts.keep(scene, "고친 글")
    void drafts.save(scene.stem)
    await vi.waitFor(() => expect(transport.countOf("drafts.save")).toBe(1))
    const reading = drafts.read(scene.stem)
    await Promise.resolve()
    expect(transport.countOf("drafts.read")).toBe(0)

    finishSave()
    await reading
    expect(transport.countOf("drafts.read")).toBe(1)
  })
})
