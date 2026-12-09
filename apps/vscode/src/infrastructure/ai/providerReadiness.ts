import type { AiTaskName } from '@storyboard/story-model';
import type { SettingsManager } from '@storyboard/story-settings';

export function isTaskProviderReady(settings: SettingsManager, taskName: AiTaskName): boolean {
  return (
    settings.getTaskProviderOverride(taskName) !== null || settings.isDefaultProviderConfigured()
  );
}
