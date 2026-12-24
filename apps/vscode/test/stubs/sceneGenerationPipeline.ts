import type { RunSceneGenerationPipelineInput, RunSceneGenerationPipelineResult } from "@storyboard/story-drafts"
import type { SceneDialogueRecord } from "@storyboard/story-model"
import { SceneGenerationPipeline } from "../../../../packages/story-app/src/drafts/sceneGenerationPipeline"

export interface FinishedSceneGeneration extends RunSceneGenerationPipelineResult {
  readonly dialogueRecord?: SceneDialogueRecord
}

export async function runSceneGenerationPipeline(
  input: RunSceneGenerationPipelineInput
): Promise<FinishedSceneGeneration> {
  const pipeline: SceneGenerationPipeline = new SceneGenerationPipeline(input)
  const written: RunSceneGenerationPipelineResult = await pipeline.writeDraft()
  const dialogueRecord: SceneDialogueRecord | undefined = await pipeline.attributeDialogue()
  return dialogueRecord === undefined ? written : { ...written, dialogueRecord }
}
