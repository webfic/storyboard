import { GenerationTraceRecorder } from '@storyboard/story-ai';

export function createSwitchedOffTraceRecorder(): GenerationTraceRecorder {
  return new GenerationTraceRecorder({
    fileSystem: {} as never,
    logger: {} as never,
    isEnabled: () => false,
    keepRunCount: () => 0,
    isFinalBeatCheckEnabled: () => false
  })
}
