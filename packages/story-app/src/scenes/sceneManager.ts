import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { ISceneRenumberer, WorkspaceScenes } from '@storyboard/story-scenes';
import type { SceneStores } from '#app/composition/sceneStores';
import { CreateSceneUseCase } from '#app/scenes/createSceneUseCase';
import {
  type EditSceneBeatRequest,
  type EditSceneBeatResult,
  EditSceneBeatUseCase,
} from '#app/scenes/editSceneBeatUseCase';
import {
  type MoveSceneRequest,
  type MoveSceneResult,
  MoveSceneUseCase,
} from '#app/scenes/moveSceneUseCase';
import {
  type RemoveSceneRequest,
  type RemoveSceneResult,
  RemoveSceneUseCase,
} from '#app/scenes/removeSceneUseCase';
import {
  type RenameSceneRequest,
  type RenameSceneResult,
  RenameSceneUseCase,
} from '#app/scenes/renameSceneUseCase';
import {
  type SetSceneTargetLengthRequest,
  type SetSceneTargetLengthResult,
  SetSceneTargetLengthUseCase,
} from '#app/scenes/setSceneTargetLengthUseCase';
import type { IChronologyRepository, ISceneRenameFollower } from '@storyboard/story-model';
import type { SceneQuestionDesk } from '#app/scenes/sceneQuestionDesk';

export interface SceneManagerDependencies {
  readonly stores: SceneStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly cards: WorkspaceCards;
  readonly chronology: IChronologyRepository;
  readonly questions: SceneQuestionDesk;
  readonly renameFollowers: readonly ISceneRenameFollower[];
}

export class SceneManager {
  private readonly createSceneUseCase: CreateSceneUseCase;
  private readonly renameSceneUseCase: RenameSceneUseCase;
  private readonly moveSceneUseCase: MoveSceneUseCase;
  private readonly removeSceneUseCase: RemoveSceneUseCase;
  private readonly setSceneTargetLengthUseCase: SetSceneTargetLengthUseCase;
  private readonly editSceneBeatUseCase: EditSceneBeatUseCase;
  private readonly questionDesk: SceneQuestionDesk;

  public constructor(dependencies: SceneManagerDependencies) {
    const { stores, fileSystem, logger, cards, chronology, renameFollowers } = dependencies;
    const scenes: WorkspaceScenes = stores.bundles;
    const sceneRenumberer: ISceneRenumberer = stores.renumberer;
    this.questionDesk = dependencies.questions;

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
      chronology,
      scenes,
      sceneRenumberer,
    });
    this.setSceneTargetLengthUseCase = new SetSceneTargetLengthUseCase({ logger, scenes });
    this.editSceneBeatUseCase = new EditSceneBeatUseCase({ logger, scenes });
  }

  public get questions(): SceneQuestionDesk {
    return this.questionDesk;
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
