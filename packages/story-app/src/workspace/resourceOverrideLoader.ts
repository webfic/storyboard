import type { StoryUri } from '@storyboard/story-format';

export type ResourceOverrideKind =
  | 'prompt'
  | 'craftContract'
  | 'promptVariants'
  | 'compositionPresets'
  | 'scenePipeline'
  | 'novelPipeline';

export interface ResourceOverrideApplied {
  readonly kind: ResourceOverrideKind;
  readonly key?: string;
  readonly file: StoryUri;
  readonly root: StoryUri;
}

export interface ResourceOverrideProblem {
  readonly file: StoryUri;
  readonly message: string;
}

export interface ResourceOverrideReport {
  readonly applied: readonly ResourceOverrideApplied[];
  readonly problems: readonly ResourceOverrideProblem[];
}

export interface IResourceOverrideLoader {
  load(): Promise<ResourceOverrideReport>;
}
