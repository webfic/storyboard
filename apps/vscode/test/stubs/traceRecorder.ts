import { GenerationTraceRecorder } from '@storyboard/story-ai';
import { defaultCallLimits } from '@storyboard/story-contracts';

export function createSwitchedOffTraceRecorder(): GenerationTraceRecorder {
  return new GenerationTraceRecorder({
    fileSystem: {} as never,
    logger: {} as never,
    isEnabled: () => false,
    keepRunCount: () => 0,
    isFinalBeatCheckEnabled: () => false,
    getCallLimits: () => defaultCallLimits
  })
}
