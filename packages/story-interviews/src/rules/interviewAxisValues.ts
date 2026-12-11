import type { InterviewAxis } from '@storyboard/story-format';

export function withValue(
  axes: readonly InterviewAxis[],
  axisId: string,
  value: { readonly id: string; readonly label: string },
): InterviewAxis[] {
  return axes.map((axis) =>
    axis.id !== axisId || axis.values.some((existing) => existing.id === value.id)
      ? axis
      : { ...axis, values: [...axis.values, value] },
  );
}
