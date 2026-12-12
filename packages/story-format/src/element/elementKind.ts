export type ElementKind = 'character' | 'background' | 'scene' | 'narrator';

export const elementKinds: readonly ElementKind[] = [
  'character',
  'background',
  'scene',
  'narrator',
];

export function isElementKind(value: string): value is ElementKind {
  return (elementKinds as readonly string[]).includes(value);
}
