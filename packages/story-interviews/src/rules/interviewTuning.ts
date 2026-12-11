import type { GenerationKnobs } from '@storyboard/story-contracts';

export type GenerationParameterDefault = (id: string) => number;

export interface InterviewTuning {
  readonly optionCount: number;
  readonly explorationOptions: number;
  readonly offBeatQuestionsPerSession: number;
  readonly maxQuestionsPerSession: number;
  readonly upcomingScenes: number;
  readonly axesPerCardType: number;
  readonly chosenWeight: number;
  readonly writtenWeight: number;
  readonly distillMinimumWeight: number;
  readonly rebuildAfterWrittenStreak: number;
  readonly skipsBeforeSetAside: number;
  readonly distillEveryAnswers: number;
}

export function resolveInterviewTuning(
  knobs: GenerationKnobs | undefined,
  parameterDefault: GenerationParameterDefault,
): InterviewTuning {
  const knob = (leaf: keyof InterviewTuning): number => {
    const id: string = `generation.interview.${leaf}`;

    return knobs?.[id] ?? parameterDefault(id);
  };

  return {
    optionCount: knob('optionCount'),
    explorationOptions: knob('explorationOptions'),
    offBeatQuestionsPerSession: knob('offBeatQuestionsPerSession'),
    maxQuestionsPerSession: knob('maxQuestionsPerSession'),
    upcomingScenes: knob('upcomingScenes'),
    axesPerCardType: knob('axesPerCardType'),
    chosenWeight: knob('chosenWeight'),
    writtenWeight: knob('writtenWeight'),
    distillMinimumWeight: knob('distillMinimumWeight'),
    rebuildAfterWrittenStreak: knob('rebuildAfterWrittenStreak'),
    skipsBeforeSetAside: knob('skipsBeforeSetAside'),
    distillEveryAnswers: knob('distillEveryAnswers'),
  };
}
