import type { CreateSceneUseCase } from '#scenes/useCases/createSceneUseCase';
import type {
  EditSceneBeatRequest,
  EditSceneBeatResult,
  EditSceneBeatUseCase,
} from '#scenes/useCases/editSceneBeatUseCase';
import type {
  MoveSceneRequest,
  MoveSceneResult,
  MoveSceneUseCase,
} from '#scenes/useCases/moveSceneUseCase';
import type {
  RemoveSceneRequest,
  RemoveSceneResult,
  RemoveSceneUseCase,
} from '#scenes/useCases/removeSceneUseCase';
import type {
  RenameSceneRequest,
  RenameSceneResult,
  RenameSceneUseCase,
} from '#scenes/useCases/renameSceneUseCase';
import type {
  SetSceneTargetLengthRequest,
  SetSceneTargetLengthResult,
  SetSceneTargetLengthUseCase,
} from '#scenes/useCases/setSceneTargetLengthUseCase';

export interface SceneManagerDependencies {
  readonly createSceneUseCase: CreateSceneUseCase;
  readonly renameSceneUseCase: RenameSceneUseCase;
  readonly moveSceneUseCase: MoveSceneUseCase;
  readonly removeSceneUseCase: RemoveSceneUseCase;
  readonly setSceneTargetLengthUseCase: SetSceneTargetLengthUseCase;
  readonly editSceneBeatUseCase: EditSceneBeatUseCase;
}

export class SceneManager {
  public constructor(private readonly deps: SceneManagerDependencies) {}

  public get creator(): CreateSceneUseCase {
    return this.deps.createSceneUseCase;
  }

  public rename(request: RenameSceneRequest): Promise<RenameSceneResult> {
    return this.deps.renameSceneUseCase.execute(request);
  }

  public move(request: MoveSceneRequest): Promise<MoveSceneResult> {
    return this.deps.moveSceneUseCase.execute(request);
  }

  public remove(request: RemoveSceneRequest): Promise<RemoveSceneResult> {
    return this.deps.removeSceneUseCase.execute(request);
  }

  public setTargetLength(request: SetSceneTargetLengthRequest): Promise<SetSceneTargetLengthResult> {
    return this.deps.setSceneTargetLengthUseCase.execute(request);
  }

  public editBeat(request: EditSceneBeatRequest): Promise<EditSceneBeatResult> {
    return this.deps.editSceneBeatUseCase.execute(request);
  }
}
