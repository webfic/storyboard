import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { IFileSystem, IStoryboardLogger, IUsageSink } from '@storyboard/story-host';
import type { ConfigBridge, SecretStore, SettingsManager } from '@storyboard/story-settings';

import { AiGateway } from '#ai/aiGateway';
import { createAiProviderRegistry, type AiProviderRegistry } from '#ai/providers/providerRegistry';
import { UsageMeter } from '#ai/rules/usageMeter';
import { recordUsageWithoutFailingPaidGeneration } from '#ai/rules/usageSinks';
import { GenerationTraceRecorder } from '#ai/stores/generationTraceRecorder';
import { UsageLedgerRecorder } from '#ai/stores/usageLedgerRecorder';

export interface AiModuleDependencies {
  readonly settings: SettingsManager;
  readonly caches: WorkspaceCaches;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly usageObserver?: IUsageSink;
}

export function buildAiModule(dependencies: AiModuleDependencies): AiGateway {
  const { settings, caches, fileSystem, logger } = dependencies;
  const configBridge: ConfigBridge = settings.reader;
  const secretStore: SecretStore = settings.secrets;

  const providerRegistry: AiProviderRegistry = createAiProviderRegistry({
    secretStore,
    configBridge,
    requireConfiguredProvider: true,
    onRiskWarning: (message) => logger.warn(message),
  });
  const usageLedger: UsageLedgerRecorder = new UsageLedgerRecorder({ caches });
  const usageMeter: UsageMeter = new UsageMeter();
  const usageSink: IUsageSink = usageMeter.wrap(
    recordUsageWithoutFailingPaidGeneration([usageLedger, dependencies.usageObserver], logger),
  );
  const traceRecorder: GenerationTraceRecorder = new GenerationTraceRecorder({
    fileSystem,
    logger,
    isEnabled: () => configBridge.isTraceEnabled(),
    keepRunCount: () => configBridge.getTraceKeepRuns(),
    isFinalBeatCheckEnabled: () => configBridge.isTraceFinalBeatCheckEnabled(),
  });

  return new AiGateway({
    providerRegistry,
    usageSink,
    logger,
    traceRecorder,
    usageMeter,
    usageLedger,
    configBridge,
    secretStore,
  });
}
