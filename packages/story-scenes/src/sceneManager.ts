import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { ISceneRenumberer } from '#scenes/ports/sceneRepositories';
import type { ISceneRenameFollower } from '#scenes/ports/sceneRenameFollower';
import type { SceneStores } from '#scenes/scenesModule';
import type { WorkspaceScenes } from '#scenes/stores/workspaceScenes';
import { CreateSceneUseCase } from '#scenes/useCases/createSceneUseCase';
import {
  type EditSceneBeatRequest,
  type EditSceneBeatResult,
  EditSceneBeatUseCase,
} from '#scenes/useCases/editSceneBeatUseCase';
import {
  type MoveSceneRequest,
  type MoveSceneResult,
  MoveSceneUseCase,
} from '#scenes/useCases/moveSceneUseCase';
import {
  type RemoveSceneRequest,
  type RemoveSceneResult,
  RemoveSceneUseCase,
} from '#scenes/useCases/removeSceneUseCase';
import {
  type RenameSceneRequest,
  type RenameSceneResult,
  RenameSceneUseCase,
} from '#scenes/useCases/renameSceneUseCase';
import {
  type SetSceneTargetLengthRequest,
  type SetSceneTargetLengthResult,
  SetSceneTargetLengthUseCase,
} from '#scenes/useCases/setSceneTargetLengthUseCase';

export interface SceneManagerDependencies {
  readonly stores: SceneStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly cards: WorkspaceCards;
  readonly renameFollowers: readonly ISceneRenameFollower[];
}

export class SceneManager {
  private readonly createSceneUseCase: CreateSceneUseCase;
  private readonly renameSceneUseCase: RenameSceneUseCase;
  private readonly moveSceneUseCase: MoveSceneUseCase;
  private readonly removeSceneUseCase: RemoveSceneUseCase;
  private readonly setSceneTargetLengthUseCase: SetSceneTargetLengthUseCase;
  private readonly editSceneBeatUseCase: EditSceneBeatUseCase;

  public constructor(dependencies: SceneManagerDependencies) {
    const { stores, fileSystem, logger, cards, renameFollowers } = dependencies;
    const scenes: WorkspaceScenes = stores.bundles;
    const sceneRenumberer: ISceneRenumberer = stores.renumberer;

    this.createSceneUseCase = new CreateSceneUseCase({ logger, scenes, sceneRenumberer });
    this.renameSceneUseCase = new RenameSceneUseCase({
      logger,
      fileSystem,
      scenes,
      sceneRenumberer,
      renameFollowers,
    });
    this.moveSceneUseCase = new MoveSceneUseCase({ logger, scenes, sceneRenumberer });
    this.removeSceneUseCase = new RemoveSceneUseCase({
      logger,
      fileSystem,
      cards,
      scenes,
      sceneRenumberer,
    });
    this.setSceneTargetLengthUseCase = new SetSceneTargetLengthUseCase({ logger, scenes });
    this.editSceneBeatUseCase = new EditSceneBeatUseCase({ logger, scenes });
  }

  public get creator(): CreateSceneUseCase {
    return this.createSceneUseCase;
  }

  public rename(request: RenameSceneRequest): Promise<RenameSceneResult> {
    return this.renameSceneUseCase.execute(request);
  }

  public move(request: MoveSceneRequest): Promise<MoveSceneResult> {
    return this.moveSceneUseCase.execute(request);
  }

  public remove(request: RemoveSceneRequest): Promise<RemoveSceneResult> {
    return this.removeSceneUseCase.execute(request);
  }

  public setTargetLength(request: SetSceneTargetLengthRequest): Promise<SetSceneTargetLengthResult> {
    return this.setSceneTargetLengthUseCase.execute(request);
  }

  public editBeat(request: EditSceneBeatRequest): Promise<EditSceneBeatResult> {
    return this.editSceneBeatUseCase.execute(request);
  }
}
