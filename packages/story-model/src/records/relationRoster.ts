import type { CharacterRole } from '#model/element/character';
import type { RelationLink } from '#model/format/card';

export interface CharacterRosterEntry {
  readonly id: string;
  readonly name: string;
  readonly role?: CharacterRole;
}

export interface RelationListCharacter {
  id: string;
  name: string;
  uri: string;
  relations: RelationLink[];
  role?: string;
}
