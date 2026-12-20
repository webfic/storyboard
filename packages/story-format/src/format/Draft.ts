import type { ProjectFormat } from '#format/format/project';

export interface Draft {
  readonly sceneStem: string;
  readonly format: ProjectFormat;
  readonly generatedAt: string;
  readonly generator?: string;
  readonly providerId?: string;
  readonly model?: string;
  readonly inputHash?: string;
  readonly warnings?: readonly string[];
  readonly body: string;
}
