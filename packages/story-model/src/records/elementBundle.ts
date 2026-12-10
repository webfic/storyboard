import type { ElementKind } from '#model/element/elementKind';
import type { ElementHeader } from '#model/element/elementHeader';
import type { Statement } from '#model/element/statement';

export interface BundleWarning {
  readonly kind: BundleWarningKind;
  readonly paths: readonly string[];
  readonly message: string;
}

export type BundleWarningKind =
  | 'unknown-entry'
  | 'changed-outside-engine'
  | 'slug-mismatch'
  | 'copied-id'
  | 'unreadable';

export interface ElementBundle {
  readonly kind: ElementKind;
  readonly path: string;
  readonly header: ElementHeader;
  readonly statements: readonly Statement[];
  readonly cardHash: string;
}
