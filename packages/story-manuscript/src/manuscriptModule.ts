import type { AiGateway } from '@storyboard/story-ai';
import type { RevisionPlanRecorder } from '@storyboard/story-drafts';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { MemoryStores } from '@storyboard/story-memory';
import type { SceneStores } from '@storyboard/story-scenes';
import { ManuscriptManager } from '#manuscript/manuscriptManager';
import { ManuscriptAssemblyRepository } from '#manuscript/stores/manuscriptAssemblyRepository';
import { AssembleManuscriptUseCase } from '#manuscript/useCases/assembleManuscriptUseCase';
import { ExportManuscriptUseCase } from '#manuscript/useCases/exportManuscriptUseCase';
import { ReviewManuscriptUseCase } from '#manuscript/useCases/reviewManuscriptUseCase';

export interface ManuscriptStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly scenes: SceneStores;
  readonly memory: MemoryStores;
}

export interface ManuscriptStores {
  readonly assembly: ManuscriptAssemblyRepository;
}

export interface ManuscriptModuleDependencies {
  readonly stores: ManuscriptStores;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
}

export function buildManuscriptStores(dependencies: ManuscriptStoresDependencies): ManuscriptStores {
  const { fileSystem, scenes, memory } = dependencies;

  return {
    assembly: new ManuscriptAssemblyRepository(
      fileSystem,
      scenes.cardFacts,
      scenes.chapters,
      memory.summaries,
    ),
  };
}

export function buildManuscriptModule(dependencies: ManuscriptModuleDependencies): ManuscriptManager {
  const { stores, logger, aiGateway } = dependencies;

  return new ManuscriptManager({
    assembleManuscriptUseCase: new AssembleManuscriptUseCase({
      logger,
      manuscriptAssembly: stores.assembly,
    }),
    reviewManuscriptUseCase: new ReviewManuscriptUseCase({
      logger,
      aiGateway,
      manuscriptReview: stores.assembly,
    }),
    exportManuscriptUseCase: new ExportManuscriptUseCase({ manuscriptExport: stores.assembly }),
    revisionPlanRecorder: dependencies.revisionPlanRecorder,
  });
}
