import { describe, expect, it } from "vitest"

import {
  ConfigFileError,
  LayeredConfiguration,
  configurationTargets,
  type IConfigFileAccess,
} from "@storyboard/story-settings"

class MemoryConfigFiles implements IConfigFileAccess {
  public readonly texts: Map<string, string> = new Map()
  private writes: number = 0

  public readText(file: string): string | undefined {
    return this.texts.get(file)
  }

  public writeText(file: string, text: string): void {
    this.writes += 1
    this.texts.set(file, text)
  }

  public versionOf(file: string): string {
    return `${this.writes}:${this.texts.get(file)?.length ?? "missing"}`
  }
}

const userFile = "/home/.storyboard/config.json"
const workFile = "/work/.storyboard/config.json"

describe("layered configuration", () => {
  it("lays the work's file over the home file without touching a disk", () => {
    const files = new MemoryConfigFiles()
    files.texts.set(userFile, JSON.stringify({ ai: { provider: { default: "claude" } }, "budget.run.limitUsd": 5 }))
    files.texts.set(workFile, JSON.stringify({ "budget.run.limitUsd": 20 }))

    const configuration = new LayeredConfiguration({ userConfigFile: userFile, workspaceConfigFile: workFile }, files)

    expect(configuration.get("ai.provider.default", "")).toBe("claude")
    expect(configuration.get("budget.run.limitUsd", 0)).toBe(20)
    expect(configuration.inspect("budget.run.limitUsd")).toEqual({ globalValue: 5, workspaceValue: 20 })
  })

  it("writes a setting into the chosen layer and reads it back", async () => {
    const files = new MemoryConfigFiles()
    const configuration = new LayeredConfiguration({ userConfigFile: userFile, workspaceConfigFile: workFile }, files)

    await configuration.update("budget.run.limitUsd", 12, configurationTargets.workspace)

    expect(JSON.parse(files.texts.get(workFile) ?? "{}")).toEqual({ budget: { run: { limitUsd: 12 } } })
    expect(configuration.get("budget.run.limitUsd", 0)).toBe(12)
  })

  it("refuses a file that is not JSON", () => {
    const files = new MemoryConfigFiles()
    files.texts.set(userFile, "{ not json")

    const configuration = new LayeredConfiguration({ userConfigFile: userFile }, files)

    expect(() => configuration.get("ai.provider.default", "")).toThrow(ConfigFileError)
  })
})
