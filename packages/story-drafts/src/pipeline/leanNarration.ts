import type { SceneCard } from '@storyboard/story-format';

export const leanNarrationSkeletonRatio: number = 1;

const littleNarrationPattern: RegExp =
  /(?:지문|서술|묘사|내레이션)(?:은|는|을|를|이|가|도)?\s*(?:(?:거의|되도록|최대한|가능한\s*한)\s*)?(?:최소|줄이(?!지)|줄여|줄인|적게|없이|덜(?=\s)|아끼(?!지)|아껴)/;
const mostlyDialoguePattern: RegExp = /(?:대사|대화)(?:로만|만으로)|대사\s*(?:위주|중심)/;

export function asksForLittleNarration(card: Pick<SceneCard, 'purpose'> | undefined): boolean {
  const purpose: string = card?.purpose ?? '';

  return littleNarrationPattern.test(purpose) || mostlyDialoguePattern.test(purpose);
}
