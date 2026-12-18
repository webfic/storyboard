import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { NewWorkWizard } from "../../../../packages/story-ui/src/components/setup/NewWorkWizard"
import { AnsweringTransport, renderWithTransport, type RpcAnswer } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
})

function wizardTransport(createAnswer: RpcAnswer = (payload) => ({ name: payload.name })): AnsweringTransport {
  return new AnsweringTransport({ "workspace.create": createAnswer })
}

describe("NewWorkWizard", () => {
  it("walks three steps and creates the work with what the writer chose", async () => {
    const transport = wizardTransport()
    renderWithTransport(<NewWorkWizard folderName="moonlight" />, transport)

    expect((screen.getByLabelText("제목") as HTMLInputElement).value).toBe("moonlight")
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "달빛 서점" } })
    fireEvent.change(screen.getByLabelText("장르"), { target: { value: "드라마" } })
    fireEvent.click(screen.getByText("다음"))

    fireEvent.change(screen.getByLabelText("시점"), { target: { value: "third-limited" } })
    fireEvent.change(screen.getByLabelText("구성"), { target: { value: "omnibus" } })
    fireEvent.click(screen.getByLabelText("중편 (약 10만 자)"))
    fireEvent.click(screen.getByText("다음"))

    fireEvent.change(screen.getByLabelText("컨셉"), { target: { value: "  매일 밤 같은 책을 찾는 손님  " } })
    expect(screen.getByText("3인칭 제한적")).toBeTruthy()
    fireEvent.click(screen.getByText("작품 만들기"))

    await waitFor(() => expect(transport.countOf("workspace.create")).toBe(1))
    expect(transport.requests[0].payload).toEqual({
      name: "달빛 서점",
      genre: "드라마",
      pov: "third-limited",
      composition: "omnibus",
      targetWordCount: 100000,
      concept: "매일 밤 같은 책을 찾는 손님",
    })
    expect(await screen.findByText("«달빛 서점»을 만들었습니다")).toBeTruthy()
  })

  it("will not go on without a title", () => {
    renderWithTransport(<NewWorkWizard folderName="" />, wizardTransport())

    expect((screen.getByText("다음") as HTMLButtonElement).disabled).toBe(true)
  })

  it("shows why the work could not be made and lets the writer try again", async () => {
    const transport = wizardTransport(() => {
      throw new Error("이미 Storyboard 작품입니다.")
    })
    renderWithTransport(<NewWorkWizard folderName="moonlight" />, transport)
    fireEvent.click(screen.getByText("다음"))
    fireEvent.click(screen.getByText("다음"))

    fireEvent.click(screen.getByText("작품 만들기"))

    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByRole("alert").textContent).toContain("이미 Storyboard 작품입니다.")
    expect((screen.getByText("작품 만들기") as HTMLButtonElement).disabled).toBe(false)
  })
})
