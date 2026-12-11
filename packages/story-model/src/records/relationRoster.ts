import type { CharacterRole, RelationLink } from '@storyboard/story-format';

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
