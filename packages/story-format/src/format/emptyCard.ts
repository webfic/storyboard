import { createEmptyBackground } from '#format/format/Background';
import { createEmptyCharacter } from '#format/format/Character';
import type { StoryboardCard } from '#format/format/card';

export function createEmptyCard(
  cardType: StoryboardCard['type'],
  id: string,
  name: string,
): StoryboardCard {
  return cardType === 'character'
    ? createEmptyCharacter(id, name)
    : createEmptyBackground(id, name);
}
