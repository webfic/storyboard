import type { ContractFieldKey } from '#model/format/project';

export interface GenerationContractReadiness {
  readonly isReady: boolean;
  readonly missing: ContractFieldKey[];
  readonly warnings: string[];
}
