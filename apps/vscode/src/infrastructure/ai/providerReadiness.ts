import type { AiTaskName } from '@storyboard/story-contracts';
import type { SettingsManager } from '@storyboard/story-app';

export function isTaskProviderReady(settings: SettingsManager, taskName: AiTaskName): boolean {
  return (
    settings.getTaskProviderOverride(taskName) !== null || settings.isDefaultProviderConfigured()
  );
}
