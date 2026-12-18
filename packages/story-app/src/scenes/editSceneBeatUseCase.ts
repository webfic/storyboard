import type { ISceneRepository, SceneRosterEntry } from '@storyboard/story-model';
import {
  readBeatTime,
  type BeatAside,
  type BeatTime,
  type SceneBeat,
  type SceneBeatDetail,
  type StoryUri,
  type ValueOrigin,
} from '@storyboard/story-format';

import {
  removeOffscreenEntries,
  writeOffscreenEntry,
  type OffscreenChange,
  type OffscreenEditRequest,
  type OffscreenEditResult,
} from '#app/scenes/offscreenEdit';
import { runUseCase, type IUseCase, type UseCaseFailure } from '@storyboard/story-model';
import type { IStoryboardLogger } from '@storyboard/story-host';

export type SceneBeatField = 'cast' | 'place' | 'time' | 'aside' | 'offscreen' | 'break';

export const sceneBeatFields: readonly SceneBeatField[] = [
  'cast',
  'place',
  'time',
  'aside',
  'offscreen',
  'break',
];

export interface SceneBeatChanges {
  readonly text?: string;
  readonly cast?: readonly string[];
  readonly place?: string;
  readonly time?: string;
  readonly aside?: BeatAside;
  readonly offscreen?: OffscreenChange;
  readonly break?: boolean;
}

export interface EditSceneBeatRequest {
  readonly workspaceRoot: StoryUri;
  readonly scene: string;
  readonly beatNumber: number;
  readonly changes: SceneBeatChanges;
  readonly origin: ValueOrigin;
  readonly removedFields: readonly SceneBeatField[];
  readonly removedOffscreen?: string;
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
      readonly kind: 'missing' | 'no-beat' | 'unknown-reference' | 'refused-offscreen' | 'refused-time';
      readonly message: string;
    }
  | UseCaseFailure;

function detailOf(beat: SceneBeat): SceneBeatDetail {
  return typeof beat === 'string' ? { text: beat } : beat;
}

function findPreviousTime(beats: readonly SceneBeat[], beatNumber: number): BeatTime | undefined {
  return beats
    .slice(0, beatNumber - 1)
    .map(detailOf)
    .flatMap(({ time, aside }) => (time === undefined || aside !== undefined ? [] : [time]))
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
  const aside: BeatAside | undefined = changes.aside ?? beat.aside;
  const shouldBreak: boolean | undefined = changes.break ?? beat.break;

  return {
    text: changes.text ?? beat.text,
    ...(cast !== undefined && isKept('cast') ? { cast: [...cast] } : {}),
    ...(place !== undefined && isKept('place') ? { place } : {}),
    ...(time !== undefined && isKept('time') ? { time } : {}),
    ...(aside !== undefined && isKept('aside') ? { aside } : {}),
    ...(beat.offscreen === undefined ? {} : { offscreen: beat.offscreen }),
    ...(shouldBreak !== undefined && isKept('break') ? { break: shouldBreak } : {}),
  };
}

function isAuthorTimeTouchedByAgent(beat: SceneBeat, { changes, removedFields, origin }: EditSceneBeatRequest): boolean {
  const isTimeTouched: boolean = changes.time !== undefined || removedFields.includes('time');
  return origin !== 'author' && isTimeTouched && typeof beat !== 'string' && beat.time?.from === 'author';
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

    if (isAuthorTimeTouchedByAgent(current, request)) {
      return {
        ok: false,
        kind: 'refused-time',
        message: `비트 ${request.beatNumber}번의 시각은 작가가 적은 것이라 바꾸거나 지우지 않습니다. 작가가 터미널에서 고칩니다.`,
      };
    }

    const changed: SceneBeatDetail = applyBeatChanges(beats, request);
    const offscreen: OffscreenEditResult = await this.editOffscreen(request, changed, beats.length);
    if (!offscreen.ok) {
      return { ok: false, kind: 'refused-offscreen', message: offscreen.message };
    }

    const { offscreen: _replaced, ...beatWithoutOffscreen } = changed;
    const edited: SceneBeatDetail = {
      ...beatWithoutOffscreen,
      ...(offscreen.entries.length === 0 ? {} : { offscreen: offscreen.entries }),
    };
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

  private async editOffscreen(
    request: EditSceneBeatRequest,
    beat: SceneBeatDetail,
    beatCount: number,
  ): Promise<OffscreenEditResult> {
    const { changes, removedFields, removedOffscreen, beatNumber, origin, workspaceRoot } = request;
    const edit: OffscreenEditRequest = { beat, beatNumber, beatCount, origin };
    const slugOf = async (reference: string): Promise<string> =>
      (await this.dependencies.scenes.findCharacterSlug(workspaceRoot, reference)) ?? reference;

    if (removedFields.includes('offscreen')) {
      return removeOffscreenEntries(
        edit,
        removedOffscreen === undefined ? undefined : await slugOf(removedOffscreen),
      );
    }

    return changes.offscreen === undefined
      ? { ok: true, entries: beat.offscreen ?? [] }
      : writeOffscreenEntry(edit, { ...changes.offscreen, who: await slugOf(changes.offscreen.who) });
  }
}
