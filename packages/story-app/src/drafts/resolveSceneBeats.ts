import type { AiGateway } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ConfigBridge } from '@storyboard/story-settings';
import type { ISceneRepository } from '@storyboard/story-model';
import {
  type BeatTime,
  describeSceneAnchor,
  placeSceneStart,
  readBeatTime,
  type SceneCard,
  type StoryUri,
  planSceneBeatCount,
  renderSceneCardBody,
  resolveSceneTargetLength,
  type SceneAnchor,
  type SceneBeat,
  type SceneFile,
} from '@storyboard/story-format';
import type {
  ExpandedSceneBeat,
} from '@storyboard/story-contracts';

export interface SceneBeatsResolverDependencies {
  readonly logger: IStoryboardLogger;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly scenes: ISceneRepository;
}

export function hasSceneBeats(scene: SceneFile): boolean {
  return (scene.card.beats?.length ?? 0) > 0;
}

export interface SceneBeatCastCard {
  readonly id: string;
  readonly name: string;
  readonly aliases?: readonly string[];
}

export interface SceneBeatsTarget {
  readonly workspaceRoot: StoryUri;
  readonly sceneUri: StoryUri;
}

export class SceneBeatsResolver {
  public constructor(private readonly dependencies: SceneBeatsResolverDependencies) {}

  public async resolve(
    target: SceneBeatsTarget,
    scene: SceneFile,
    characters: readonly SceneBeatCastCard[],
  ): Promise<SceneFile> {
    const { logger, configBridge, scenes } = this.dependencies;

    if (!configBridge.isAutoBeatsEnabled() || hasSceneBeats(scene)) {
      return scene;
    }

    const anchors: readonly SceneAnchor[] = scene.card.anchors ?? [];
    let beats: SceneBeat[];
    try {
      beats = placeSceneStart(
        await this.propose(target.workspaceRoot, scene, characters, anchors.map(describeSceneAnchor)),
        anchors.find(({ kind }) => kind === 'start'),
      );
    } catch (error) {
      logger.warn(`씬 비트를 전개하지 못했습니다: ${String(error)}`);
      return scene;
    }

    if (beats.length === 0) {
      logger.warn('씬 비트 전개 응답이 비어 있어 카드의 재료로만 생성합니다.');
      return scene;
    }

    try {
      await scenes.writeBeatsByUri(target.sceneUri, beats);
    } catch (error) {
      logger.warn(`씬 비트를 저장하지 못했습니다: ${String(error)}`);
    }

    return withSceneBeats(scene, beats);
  }

  public async propose(
    workspaceRoot: StoryUri,
    scene: SceneFile,
    characters: readonly SceneBeatCastCard[],
    fixedTimes: readonly string[] = [],
  ): Promise<SceneBeat[]> {
    const { configBridge, aiGateway } = this.dependencies;
    const targetLength: number | undefined = resolveSceneTargetLength(
      scene.frontmatter.targetWordCount,
      scene.body,
    );
    const beatCount: number = planSceneBeatCount(
      targetLength,
      configBridge.getCharsPerBeat(),
      configBridge.getMinBeats(),
    );

    const proposals: ExpandedSceneBeat[] = await aiGateway
      .createService(workspaceRoot)
      .proposeSceneBeats(
        {
          sceneBody: renderSceneCardBody({ ...scene.card, beats: undefined }),
          ...(scene.summaryText === undefined ? {} : { summary: scene.summaryText }),
          grounding: scene.frontmatter.grounding,
          characterNames: characters.map((character) => character.name),
          beatCount,
          ...(fixedTimes.length === 0 ? {} : { fixedTimes }),
        },
        {
          providerId: aiGateway.getTaskProvider('sceneBeats'),
          attribution: { primary: { kind: 'scene', id: scene.stem } },
        },
      );

    return toSceneBeats(proposals, characters);
  }
}

function indexCharacterRefs(characters: readonly SceneBeatCastCard[]): ReadonlyMap<string, string> {
  return new Map<string, string>(
    characters.flatMap((character) =>
      [character.id, character.name, ...(character.aliases ?? [])].map((ref): [string, string] => [ref, character.id]),
    ),
  );
}

function toSceneBeat(
  proposal: ExpandedSceneBeat,
  idByRef: ReadonlyMap<string, string>,
  previousTime: BeatTime | undefined,
): SceneBeat {
  const cast: string[] = [...new Set(proposal.cast.map((name) => idByRef.get(name) ?? name))];
  if (cast.length === 0 && proposal.place === undefined && proposal.time === undefined) {
    return proposal.text;
  }

  return {
    text: proposal.text,
    ...(cast.length > 0 ? { cast } : {}),
    ...(proposal.place === undefined ? {} : { place: proposal.place }),
    ...(proposal.time === undefined
      ? {}
      : {
          time: readBeatTime(proposal.time, {
            from: 'agent',
            ...(previousTime === undefined ? {} : { previous: previousTime }),
          }),
        }),
  };
}

export function toSceneBeats(
  proposals: readonly ExpandedSceneBeat[],
  characters: readonly SceneBeatCastCard[],
): SceneBeat[] {
  const idByRef: ReadonlyMap<string, string> = indexCharacterRefs(characters);
  let previousTime: BeatTime | undefined;

  return proposals.map((proposal): SceneBeat => {
    const beat: SceneBeat = toSceneBeat(proposal, idByRef, previousTime);
    previousTime = typeof beat === 'string' ? previousTime : (beat.time ?? previousTime);
    return beat;
  });
}

export function withSceneBeats(scene: SceneFile, beats: readonly SceneBeat[]): SceneFile {
  const card: SceneCard = { ...scene.card, beats: [...beats] };

  return { ...scene, card, body: renderSceneCardBody(card, scene.summaryText) };
}
