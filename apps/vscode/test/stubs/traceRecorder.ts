import { GenerationTraceRecorder } from "@storyboard/story-engine"

export function createSwitchedOffTraceRecorder(): GenerationTraceRecorder {
  return new GenerationTraceRecorder({
    fileSystem: {} as never,
    logger: {} as never,
    isEnabled: () => false,
    keepRunCount: () => 0,
    isFinalBeatCheckEnabled: () => false
  })
}
