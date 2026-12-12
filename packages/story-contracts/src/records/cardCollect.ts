export type CardCollectProposal =
  | {
      kind: 'attribute';
      key: string;
      value: string;
      id: string;
      sourceScenes: string[];
      before?: string;
    }
  | {
      kind: 'relation';
      target: string;
      type: string;
      id: string;
      sourceScenes: string[];
      before?: string;
    }
  | {
      kind: 'relationSpeech';
      target: string;
      speech: string;
      id: string;
      sourceScenes: string[];
      type?: string;
      before?: string;
    }
  | {
      kind: 'arc';
      summary: string;
      id: string;
      sourceScenes: string[];
      before?: string;
    }
  | { kind: 'trait'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'alias'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'tag'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'descriptionLine'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'voiceLine'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'desireLine'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'sense'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'layoutLine'; value: string; id: string; sourceScenes: string[] }
  | { kind: 'ruleLine'; value: string; id: string; sourceScenes: string[] }
  | {
      kind: 'scalar';
      field: 'time' | 'weather';
      after: string;
      id: string;
      sourceScenes: string[];
      before?: string;
    }
  | { kind: 'characterId'; value: string; id: string; sourceScenes: string[] };

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

export type CardCollectProposalDraft = DistributiveOmit<CardCollectProposal, 'id' | 'sourceScenes'>;

export function cardCollectProposalId(proposal: CardCollectProposalDraft): string {
  switch (proposal.kind) {
    case 'attribute':
      return `attribute:${proposal.key}`;
    case 'relation':
      return `relation:${proposal.target}`;
    case 'relationSpeech':
      return `relationSpeech:${proposal.target}`;
    case 'arc':
      return 'arc';
    case 'scalar':
      return `scalar:${proposal.field}`;
    case 'characterId':
      return `characterId:${proposal.value}`;
    default:
      return `${proposal.kind}:${proposal.value}`;
  }
}
