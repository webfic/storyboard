import { cleanup, render } from "@testing-library/react"
import { Clapperboard } from "lucide-react"
import postcss from "postcss"
import React from "react"
import tailwindcss from "tailwindcss"
import { afterEach, describe, expect, it } from "vitest"

import { EmptyState } from "@webview/components/ui/EmptyState"
import { SidebarPlaceholder } from "@webview/components/sidebar/Placeholder"

import tailwindConfig from "../../../webview-ui/tailwind.config.cjs"

const parchmentAsConfigured: string = tailwindConfig.theme.extend.colors.sb.parchment

async function buildCssFor(element: React.ReactElement): Promise<string> {
  const { container } = render(element)
  const usedClasses = { ...tailwindConfig, content: [{ raw: container.innerHTML }] }
  const built = await postcss([tailwindcss(usedClasses)]).process("@tailwind utilities;", { from: undefined })
  return built.css
}

describe("the box behind an empty screen (#344)", () => {
  afterEach(() => {
    cleanup()
  })

  it("paints the empty state with the configured parchment, not a stronger one", async () => {
    const css: string = await buildCssFor(
      <EmptyState icon={Clapperboard} title="아직 씬이 없습니다" description="씬을 만들 수 있습니다." />
    )

    expect(css).toContain(`background-color: ${parchmentAsConfigured}`)
  })

  it("paints the sidebar placeholder the same way", async () => {
    const css: string = await buildCssFor(<SidebarPlaceholder />)

    expect(css).toContain(`background-color: ${parchmentAsConfigured}`)
  })
})
