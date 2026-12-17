import type { ISceneRepository, SceneRosterEntry } from '@storyboard/story-model';
import {
  readBeatTime,
  type BeatTime,
  type SceneBeat,
  type SceneBeatDetail,
  type StoryUri,
  type ValueOrigin,
} from '@storyboard/story-format';

import { runUseCase, type IUseCase, type UseCaseFailure } from '@storyboard/story-model';
import type { IStoryboardLogger } from '@storyboard/story-host';

export type SceneBeatField = 'cast' | 'place' | 'time' | 'break';

export const sceneBeatFields: readonly SceneBeatField[] = ['cast', 'place', 'time', 'break'];

export interface SceneBeatChanges {
  readonly text?: string;
  readonly cast?: readonly string[];
  readonly place?: string;
  readonly time?: string;
  readonly break?: boolean;
}

export interface EditSceneBeatRequest {
  readonly workspaceRoot: StoryUri;
  readonly scene: string;
  readonly beatNumber: number;
  readonly changes: SceneBeatChanges;
  readonly origin: ValueOrigin;
  readonly removedFields: readonly SceneBeatField[];
}

export type EditSceneBeatResult =
  | {
      readonly ok: true;
      readonly kind: 'edited';
      readonly stem: string;
      readonly beatNumber: number;
      readonly beat: SceneBeatDetail;
    }
  | {
      readonly ok: false;
      readonly kind: 'missing' | 'no-beat' | 'unknown-reference';
      readonly message: string;
    }
  | UseCaseFailure;

function detailOf(beat: SceneBeat): SceneBeatDetail {
  return typeof beat === 'string' ? { text: beat } : beat;
}

function findPreviousTime(beats: readonly SceneBeat[], beatNumber: number): BeatTime | undefined {
  return beats
    .slice(0, beatNumber - 1)
    .flatMap((beat) => detailOf(beat).time ?? [])
    .at(-1);
}

function applyBeatChanges(
  beats: readonly SceneBeat[],
  { beatNumber, changes, origin, removedFields }: EditSceneBeatRequest,
): SceneBeatDetail {
  const beat: SceneBeatDetail = detailOf(beats[beatNumber - 1] as SceneBeat);
  const previous: BeatTime | undefined = findPreviousTime(beats, beatNumber);
  const isKept = (field: SceneBeatField): boolean => !removedFields.includes(field);
  const cast: readonly string[] | undefined = changes.cast ?? beat.cast;
  const place: string | undefined = changes.place ?? beat.place;
  const time: BeatTime | undefined =
    changes.time === undefined
      ? beat.time
      : readBeatTime(changes.time, { from: origin, ...(previous === undefined ? {} : { previous }) });
  const shouldBreak: boolean | undefined = changes.break ?? beat.break;

  const { cast: _cast, place: _place, time: _time, break: _break, ...untouched } = beat;
  return {
    ...untouched,
    text: changes.text ?? beat.text,
    ...(cast !== undefined && isKept('cast') ? { cast: [...cast] } : {}),
    ...(place !== undefined && isKept('place') ? { place } : {}),
    ...(time !== undefined && isKept('time') ? { time } : {}),
    ...(shouldBreak !== undefined && isKept('break') ? { break: shouldBreak } : {}),
  };
}

export interface EditSceneBeatUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly scenes: ISceneRepository;
}

export class EditSceneBeatUseCase implements IUseCase<EditSceneBeatRequest, EditSceneBeatResult> {
  public constructor(private readonly dependencies: EditSceneBeatUseCaseDependencies) {}

  public async execute(request: EditSceneBeatRequest): Promise<EditSceneBeatResult> {
    return await runUseCase<EditSceneBeatResult>(
      this.dependencies.logger,
      'Edit scene beat failed',
      () => this.edit(request),
    );
  }

  private async edit(request: EditSceneBeatRequest): Promise<EditSceneBeatResult> {
    const { scenes } = this.dependencies;
    const found: SceneRosterEntry | undefined = await scenes.find(request.workspaceRoot, request.scene);
    if (found === undefined) {
      return { ok: false, kind: 'missing', message: `씬이 없습니다: ${request.scene}` };
    }

    const beats: readonly SceneBeat[] = found.file.card.beats ?? [];
    const current: SceneBeat | undefined = beats[request.beatNumber - 1];
    if (current === undefined) {
      return {
        ok: false,
        kind: 'no-beat',
        message: `${found.file.stem} 에는 비트 ${request.beatNumber}번이 없습니다 (비트 ${beats.length}개).`,
      };
    }

    const edited: SceneBeatDetail = applyBeatChanges(beats, request);
    const unknown: readonly string[] = await scenes.findUnknownBeatReferences(request.workspaceRoot, edited);
    if (unknown.length > 0) {
      return {
        ok: false,
        kind: 'unknown-reference',
        message: `카드가 없는 인물·장소입니다: ${unknown.join(', ')}`,
      };
    }

    await scenes.writeBeats(
      request.workspaceRoot,
      found.file.stem,
      beats.map((beat, index) => (index === request.beatNumber - 1 ? edited : beat)),
    );
    return { ok: true, kind: 'edited', stem: found.file.stem, beatNumber: request.beatNumber, beat: edited };
  }
}
