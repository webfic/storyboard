import type { ElementBundle } from '@storyboard/story-contracts';
import { getElementDisplayName, type CharacterRole, type Statement } from '@storyboard/story-format';

export interface CardRelationPerson {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly role?: CharacterRole;
}

export interface CardRelationEdge {
  readonly fromId: string;
  readonly toId: string;
  readonly text: string;
}

export interface CardRelationGraph {
  readonly people: readonly CardRelationPerson[];
  readonly relations: readonly CardRelationEdge[];
}

export function buildCardRelationGraph(characterBundles: readonly ElementBundle[]): CardRelationGraph {
  const people: CardRelationPerson[] = characterBundles.map(personOf);
  const personIds: ReadonlySet<string> = new Set(people.map((person: CardRelationPerson): string => person.id));

  return {
    people,
    relations: characterBundles.flatMap((bundle: ElementBundle): CardRelationEdge[] =>
      bundle.statements.flatMap((statement: Statement): CardRelationEdge[] => {
        const target: string | undefined = statement.facet === 'relation' ? statement.about : undefined;
        return target !== undefined && personIds.has(target)
          ? [{ fromId: bundle.header.id, toId: target, text: statement.value }]
          : [];
      }),
    ),
  };
}

function personOf(bundle: ElementBundle): CardRelationPerson {
  return {
    id: bundle.header.id,
    slug: bundle.header.slug,
    name: getElementDisplayName(bundle.header),
    ...(bundle.header.kind === 'character' && bundle.header.role !== undefined
      ? { role: bundle.header.role }
      : {}),
  };
}
