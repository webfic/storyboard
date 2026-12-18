import sqlite3InitModule from "@sqlite.org/sqlite-wasm"
import { describe, expect, it, vi } from "vitest"

import { LayeredConfiguration, configurationTargets } from "@storyboard/story-settings"
import { FileSystemSecretStorage } from "../../../../packages/story-host-web/src/fileSystemSecretStorage"
import { OpfsFileSystem } from "../../../../packages/story-host-web/src/opfsFileSystem"
import { PreloadedConfigFileAccess } from "../../../../packages/story-host-web/src/preloadedConfigFileAccess"
import { SqliteWasmDatabaseHost } from "../../../../packages/story-host-web/src/sqliteWasmDatabaseHost"
import { WebHostProcess } from "../../../../packages/story-host-web/src/webHostProcess"
import { WebUri } from "../../../../packages/story-host-web/src/webUri"
import { MemoryOpfsDirectory } from "../../stubs/memoryOpfs"

const text = (value: string): Uint8Array => new TextEncoder().encode(value)
const read = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

describe("web uri", () => {
  it("keeps posix paths under one root and round-trips through text", () => {
    const uri = WebUri.file("works/moonlight/./scene/../draft/001.md")

    expect(uri.path).toBe("/works/moonlight/draft/001.md")
    expect(uri.fsPath).toBe(uri.path)
    expect(WebUri.parse(uri.toString()).path).toBe(uri.path)
    expect(uri.with({ path: "/works/other" }).toString()).toBe("file:///works/other")
    expect(() => WebUri.parse("https://example.com")).toThrow("파일 주소가 아닙니다")
  })
})

describe("origin private file system", () => {
  it("writes, reads, lists and deletes files inside folders it makes", async () => {
    const fileSystem = new OpfsFileSystem(new MemoryOpfsDirectory())
    const draft = WebUri.file("/works/moonlight/draft/001.md")

    await fileSystem.writeFile(draft, text("첫 문장"))
    await fileSystem.writeFile(draft, text("짧게"))

    expect(read(await fileSystem.readFile(draft))).toBe("짧게")
    expect(await fileSystem.exists(draft)).toBe(true)
    expect(await fileSystem.listFileNames(WebUri.file("/works/moonlight/draft"))).toEqual(["001.md"])
    expect(await fileSystem.readDirectory(WebUri.file("/works/moonlight"))).toEqual([["draft", { type: "directory" }]])
    expect(await fileSystem.modifiedTime(draft)).toBeGreaterThan(0)

    await fileSystem.delete(WebUri.file("/works/moonlight/draft"))

    expect(await fileSystem.exists(draft)).toBe(false)
    expect(await fileSystem.modifiedTime(draft)).toBe(0)
    await expect(fileSystem.readFile(draft)).rejects.toThrow()
    await fileSystem.delete(WebUri.file("/works/missing"))
  })

  it("tells whether a path lies inside a folder", async () => {
    const fileSystem = new OpfsFileSystem(new MemoryOpfsDirectory())

    expect(await fileSystem.isRealPathInside(WebUri.file("/works/a/b.md"), WebUri.file("/works/a"))).toBe(true)
    expect(await fileSystem.isRealPathInside(WebUri.file("/works/ab/b.md"), WebUri.file("/works/a"))).toBe(false)
    expect(await fileSystem.isRealPathInside(WebUri.file("/works/a/../b"), WebUri.file("/works/a"))).toBe(false)
  })
})

describe("settings and secrets kept in the browser", () => {
  it("reads config files loaded at start and writes changes back", async () => {
    const fileSystem = new OpfsFileSystem(new MemoryOpfsDirectory())
    const userFile = "/home/.storyboard/config.json"
    await fileSystem.writeFile(WebUri.file(userFile), text(JSON.stringify({ ai: { provider: { default: "claude" } } })))
    const access = await PreloadedConfigFileAccess.load(fileSystem, [userFile], vi.fn())
    const configuration = new LayeredConfiguration({ userConfigFile: userFile }, access)

    expect(configuration.get("ai.provider.default", "")).toBe("claude")
    await configuration.update("ai.provider.default", "openai", configurationTargets.user)
    await access.whenWritten()

    expect(configuration.get("ai.provider.default", "")).toBe("openai")
    expect(JSON.parse(read(await fileSystem.readFile(WebUri.file(userFile))))).toEqual({ ai: { provider: { default: "openai" } } })
  })

  it("reports a config write that fails instead of dropping it silently", async () => {
    const fileSystem = new OpfsFileSystem(new MemoryOpfsDirectory())
    const onWriteFailure = vi.fn()
    const access = await PreloadedConfigFileAccess.load(fileSystem, [], onWriteFailure)
    vi.spyOn(fileSystem, "writeFile").mockRejectedValueOnce(new Error("저장소가 가득 찼습니다"))

    access.writeText("/home/.storyboard/config.json", "{}")
    await access.whenWritten()

    expect(onWriteFailure).toHaveBeenCalledWith(expect.objectContaining({ message: "저장소가 가득 찼습니다" }))
  })

  it("keeps API keys in a file and tells listeners which key changed", async () => {
    const storage = new FileSystemSecretStorage(new OpfsFileSystem(new MemoryOpfsDirectory()), "/home/.storyboard/secrets.json")
    const changes: string[] = []
    storage.onDidChange(({ key }) => changes.push(key))

    await storage.store("claude", "sk-test")
    expect(await storage.get("claude")).toBe("sk-test")
    await storage.delete("claude")

    expect(await storage.get("claude")).toBeUndefined()
    expect(changes).toEqual(["claude", "claude"])
  })
})

describe("browser host process and database", () => {
  it("knows only its own worker as running and repeats a tick until disposed", () => {
    vi.useFakeTimers()
    const host = new WebHostProcess()
    const tick = vi.fn()

    const repeating = host.repeatInBackground(1000, tick)
    vi.advanceTimersByTime(2500)
    repeating.dispose()
    vi.advanceTimersByTime(5000)

    expect(host.hostname).toBe("browser")
    expect(host.isRunning(host.pid)).toBe(true)
    expect(host.isRunning(host.pid + 1)).toBe(false)
    expect(tick).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it("answers the engine's queries through the WebAssembly SQLite", async () => {
    const sqlite3 = await sqlite3InitModule()
    const host = new SqliteWasmDatabaseHost(() => new sqlite3.oo1.DB(":memory:"))
    const database = await host.open(WebUri.file("/works/moonlight/.storyboard/cache/storyboard.db"))

    database.execute("create table lock (owner text, pid integer)")
    database.run("insert into lock values (?, ?)", ["desktop", 42])

    expect(database.all("select owner, pid from lock where pid = ?", [42])).toEqual([{ owner: "desktop", pid: 42 }])
    database.close()
  })
})
