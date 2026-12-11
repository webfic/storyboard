import type { SectionViolationKind } from '#model/contracts/sectionViolationKinds';

export interface DraftWarning extends SceneWarning {
  readonly stage?: string;
  readonly start?: number;
  readonly end?: number;
}

export function draftWarningMessages(warnings: readonly DraftWarning[]): readonly string[] {
  return warnings.map((warning) => warning.message);
}

export type SceneSectionUnit = 'skeleton' | 'expansion';

export interface SceneWarning {
  readonly message: string;
  readonly kinds?: readonly SectionViolationKind[];
  readonly sectionNumber?: number;
  readonly sectionUnit?: SceneSectionUnit;
  readonly passageNumbers?: readonly number[];
  readonly beatNumbers?: readonly number[];
}
