import type { UsageRecord } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';

export interface IUsageSink {
  record(workspaceRoot: StoryUri, usage: UsageRecord): Promise<void>;
}
