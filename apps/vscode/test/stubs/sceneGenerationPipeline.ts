import type { RunSceneGenerationPipelineInput, RunSceneGenerationPipelineResult } from "@storyboard/story-drafts"
import { SceneGenerationPipeline } from "../../../../packages/story-app/src/drafts/sceneGenerationPipeline"

export async function runSceneGenerationPipeline(
  input: RunSceneGenerationPipelineInput
): Promise<RunSceneGenerationPipelineResult> {
  return await new SceneGenerationPipeline(input).run()
}
