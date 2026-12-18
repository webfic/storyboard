import { tellChronology, type ChronologyTelling } from '@storyboard/story-chronology';
import {
  ChronologyParseError,
  type NarrationDirective,
  type StoryChronology,
  type StoryUri,
} from '@storyboard/story-format';
import type { ICardRepository, IChronologyRepository, ISceneRepository } from '@storyboard/story-model';

import { loadChronologyLookup, type ChronologyLookup } from '#app/chronology/chronologyLookup';

export type SceneChronologyReading =
  | { readonly kind: 'none' }
  | { readonly kind: 'unreadable'; readonly warning: string }
  | { readonly kind: 'read'; readonly telling: ChronologyTelling };

export interface SceneChronologyTellerDependencies {
  readonly chronology: IChronologyRepository;
  readonly scenes: ISceneRepository;
  readonly cards: ICardRepository;
}

type ChronologyFileReading =
  | { readonly kind: 'none' }
  | { readonly kind: 'unreadable'; readonly warning: string }
  | { readonly kind: 'read'; readonly chronology: StoryChronology };

export function focalOf(narration: NarrationDirective | undefined): string | undefined {
  return narration?.knowledge === 'omniscient' ? undefined : narration?.focal;
}

export function tellingOf(reading: SceneChronologyReading): ChronologyTelling | undefined {
  return reading.kind === 'read' ? reading.telling : undefined;
}

export function warningOf(reading: SceneChronologyReading): string | undefined {
  return reading.kind === 'unreadable' ? reading.warning : undefined;
}

export class SceneChronologyTeller {
  public constructor(private readonly dependencies: SceneChronologyTellerDependencies) {}

  public async tell(workspaceRoot: StoryUri, stem: string, focal?: string): Promise<SceneChronologyReading> {
    const file: ChronologyFileReading = await this.read(workspaceRoot);
    if (file.kind !== 'read') {
      return file;
    }

    const lookup: ChronologyLookup = await loadChronologyLookup(this.dependencies, workspaceRoot);
    const sceneId: string | undefined = lookup.sceneIdOf(stem);
    if (sceneId === undefined) {
      return { kind: 'none' };
    }

    const focalId: string | undefined = focal === undefined ? undefined : lookup.characterIdOf(focal);
    return {
      kind: 'read',
      telling: tellChronology({
        chronology: file.chronology,
        scenes: lookup.sketches,
        sceneId,
        ...(focalId === undefined ? {} : { focal: focalId }),
        nameOf: (id: string): string => lookup.names.get(id) ?? id,
      }),
    };
  }

  private async read(workspaceRoot: StoryUri): Promise<ChronologyFileReading> {
    try {
      const chronology: StoryChronology | undefined = await this.dependencies.chronology.read(workspaceRoot);
      const isEmpty: boolean = chronology === undefined || (chronology.scenes.length === 0 && chronology.events.length === 0);
      return chronology === undefined || isEmpty ? { kind: 'none' } : { kind: 'read', chronology };
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return { kind: 'unreadable', warning: `연대기를 읽지 못해 이번 생성에 쓰지 않았습니다: ${error.message}` };
      }

      throw error;
    }
  }
}
