export interface OpenWorkDescription {
  readonly folder: string;
  readonly title: string;
  readonly needsSetup: boolean;
}

export type HostRequest =
  | { readonly kind: 'list-works' }
  | { readonly kind: 'open-work'; readonly folder: string | null }
  | { readonly kind: 'create-work-folder'; readonly name: string };

export interface HostAnswers {
  readonly 'list-works': readonly string[];
  readonly 'open-work': OpenWorkDescription | null;
  readonly 'create-work-folder': string;
}

export type PageToWorkerMessage =
  | { readonly channel: 'host'; readonly requestId: string; readonly request: HostRequest }
  | { readonly channel: 'screen'; readonly message: unknown };

export type WorkerToPageMessage =
  | { readonly channel: 'host-answer'; readonly requestId: string; readonly answer?: unknown; readonly error?: string }
  | { readonly channel: 'work-changed'; readonly work: OpenWorkDescription | null }
  | { readonly channel: 'screen'; readonly message: unknown };

export const worksDirectory: string = '/works';
export const homeStoryboardDirectory: string = '/home/.storyboard';
