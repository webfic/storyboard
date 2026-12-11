import type { CharacterCard } from '#format/format/card';

export type Character = CharacterCard;

export function createEmptyCharacter(id: string, name: string): Character {
  return {
    type: 'character',
    id,
    name,
    profile: `profile/${id}.png`,
    role: 'main',
    attributes: {},
    traits: [],
    description: [],
    voice: [],
    desire: [],
    relations: [],
  };
}
