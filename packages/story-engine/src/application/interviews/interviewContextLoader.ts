import type { ConfigBridge } from '@storyboard/story-settings';
import type { StoryboardAiService } from '@storyboard/story-ai';
import {
  computeInterviewContractHash,
  computeInterviewSceneHash,
  getStoryboardProjectPaths,
  sceneBeatText,
  scenePath,
  serializeCard,
  type BibleSubjectKind,
  type InterviewAxesFile,
  type InterviewAxis,
  type InterviewAxisSet,
  type InterviewCardValues,
  type InterviewRecord,
  type InterviewSceneAxes,
  type InterviewTallies,
  type InterviewWorkingModel,
  type OutlineSynopsis,
  type SceneFile,
  type SceneListItem,
  type StoryboardCard,
  type StoryboardProject,
  type StoryUri,
  type UsageAttribution,
} from '@storyboard/story-model';

import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { ICardSidebarRepository } from '#engine/application/cards/cardSidebarRepository';
import type { ISceneSidebarRepository } from '#engine/application/cards/sceneSidebarRepository';
import type {
  IProjectRepository,
  ISceneRepository,
} from '#engine/application/drafts/draftRepositories';
import { withValue } from '#engine/application/interviews/interviewAxisValues';
import {
  chooseUpcomingScenes,
  computeInterviewCardHash,
  isSceneJudgedForAxes,
  orderScenesUpcomingFirst,
  readSceneAxisScope,
  type BeatSituationOptions,
  type InterviewSceneAxisScope,
} from '#engine/application/interviews/interviewCoverage';
import type { IInterviewRepository } from '#engine/application/interviews/interviewRepository';
import { describeSceneKind } from '#engine/application/interviews/interviewSceneDescription';
import {
  resolveInterviewTuning,
  type InterviewTuning,
} from '#engine/application/interviews/interviewTuning';
import type { InterviewSceneRequest } from '#engine/application/interviews/questionStrategy';
import type { INoteAbsorbRepository } from '#engine/application/notes/noteAbsorbRepository';
import type { IOutlineRepository } from '#engine/application/novel/novelPipelinePorts';
import type { IStoryboardLogger } from '@storyboard/story-host';

export interface InterviewContext {
  readonly workspaceRoot: StoryUri;
  readonly card: StoryboardCard;
  readonly cardType: BibleSubjectKind;
  readonly situationOptions: BeatSituationOptions;
  readonly project: StoryboardProject;
  readonly scenes: readonly SceneFile[];
  readonly axes: readonly InterviewAxis[];
  readonly sceneAxisScope: InterviewSceneAxisScope;
  readonly isUntilDecided: boolean;
  readonly model: InterviewWorkingModel;
  readonly tuning: InterviewTuning;
  readonly ai: StoryboardAiService;
  readonly attribution: UsageAttribution;
  readonly relationTargetNames: ReadonlyMap<string, string>;
  readonly characters: readonly StoryboardCard[];
}

const emptyTallies: InterviewTallies = {};

const scenesPerAxisScopeRequest: number = 8;

function cardTypeOf(card: StoryboardCard): BibleSubjectKind {
  return card.type === 'character' ? 'character' : 'background';
}

function withCardValues(
  axes: readonly InterviewAxis[],
  cardValues: InterviewCardValues | undefined,
): InterviewAxis[] {
  return Object.entries(cardValues ?? {}).reduce(
    (merged: InterviewAxis[], [axisId, values]) =>
      values.reduce((current: InterviewAxis[], value) => withValue(current, axisId, value), merged),
    [...axes],
  );
}

export interface InterviewContextLoaderDependencies {
  readonly logger: IStoryboardLogger;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly scenes: ISceneRepository;
  readonly sceneSidebar: ISceneSidebarRepository;
  readonly project: IProjectRepository;
  readonly outline: IOutlineRepository;
  readonly cardSidebar: ICardSidebarRepository;
  readonly noteAbsorb: INoteAbsorbRepository;
  readonly interviews: IInterviewRepository;
  readonly now: () => Date;
  readonly situationOptionsFor: (workspaceRoot: StoryUri, card: StoryboardCard) => Promise<BeatSituationOptions>;
}

export class InterviewContextLoader {
  public constructor(private readonly dependencies: InterviewContextLoaderDependencies) {}

  public async loadContextForNewSession(
    workspaceRoot: StoryUri,
    card: StoryboardCard,
    sceneRequest: InterviewSceneRequest,
    sessionId: string,
  ): Promise<InterviewContext> {
    return this.ensureCardAnswers(
      await this.forgetUnansweredQuestions(
        workspaceRoot,
        await this.loadContext(workspaceRoot, card, sceneRequest, sessionId),
      ),
    );
  }

  public async loadContext(
    workspaceRoot: StoryUri,
    card: StoryboardCard,
    sceneRequest: InterviewSceneRequest,
    sessionId: string,
  ): Promise<InterviewContext> {
    const isUntilDecided: boolean = sceneRequest.shouldAskUntilDecided === true;
    const cardType: BibleSubjectKind = cardTypeOf(card);
    const tuning: InterviewTuning = resolveInterviewTuning(
      this.dependencies.configBridge.getSceneGenerationTuning(),
    );
    const project: StoryboardProject = await this.dependencies.project.read(
      getStoryboardProjectPaths(workspaceRoot).projectJson,
    );
    const ai: StoryboardAiService = this.dependencies.aiGateway.createService(workspaceRoot);
    const attribution: UsageAttribution = { primary: { kind: cardType, id: card.id } };
    const scenes: SceneFile[] = await this.loadUpcomingScenes(workspaceRoot, tuning, sceneRequest);
    const axes: readonly InterviewAxis[] = await this.ensureAxes(
      workspaceRoot,
      cardType,
      project,
      scenes,
      tuning,
      ai,
      attribution,
    );
    const sceneAxisScope: InterviewSceneAxisScope = await this.ensureSceneAxisScope(workspaceRoot, cardType, scenes, {
      ai,
      attribution,
    });
    const model: InterviewWorkingModel = await this.ensureWorkingModel(workspaceRoot, card, cardType, sessionId);
    const situationOptions: BeatSituationOptions = await this.dependencies.situationOptionsFor(workspaceRoot, card);

    const relationTargetNames: ReadonlyMap<string, string> = await this.loadRelationTargetNames(
      workspaceRoot,
      card,
    );

    return {
      workspaceRoot,
      card,
      cardType,
      situationOptions,
      project,
      scenes,
      axes: withCardValues(axes, model.cardValues),
      sceneAxisScope,
      isUntilDecided,
      model,
      tuning,
      ai,
      attribution,
      relationTargetNames,
      characters: await this.loadCards(workspaceRoot, 'character'),
    };
  }

  public async loadCards(workspaceRoot: StoryUri, kind: BibleSubjectKind): Promise<StoryboardCard[]> {
    const cards: StoryboardCard[] = [];

    for (const summary of await this.dependencies.cardSidebar.list(workspaceRoot, kind)) {
      const card: StoryboardCard | undefined = await this.dependencies.noteAbsorb.loadCard(
        workspaceRoot,
        kind,
        summary.id,
      );
      if (card !== undefined) {
        cards.push(card);
      }
    }

    return cards;
  }

  public async isContractStale(workspaceRoot: StoryUri, context: InterviewContext): Promise<boolean> {
    const file: InterviewAxesFile = await this.dependencies.interviews.loadAxes(workspaceRoot);
    const set: InterviewAxisSet | undefined = file[context.cardType];

    return (
      set !== undefined && set.contractHash !== computeInterviewContractHash(context.project.setting)
    );
  }

  private async forgetUnansweredQuestions(
    workspaceRoot: StoryUri,
    context: InterviewContext,
  ): Promise<InterviewContext> {
    const answeredRecords: InterviewRecord[] = context.model.records.filter(
      (record) => record.answer !== undefined,
    );
    if (answeredRecords.length === context.model.records.length) {
      return context;
    }

    const model: InterviewWorkingModel = { ...context.model, records: answeredRecords };
    await this.dependencies.interviews.saveWorkingModel(workspaceRoot, model);

    return { ...context, model };
  }

  private async loadRelationTargetNames(
    workspaceRoot: StoryUri,
    card: StoryboardCard,
  ): Promise<ReadonlyMap<string, string>> {
    const names: Map<string, string> = new Map<string, string>();
    if (card.type !== 'character') {
      return names;
    }

    for (const relation of card.relations ?? []) {
      const target: StoryboardCard | undefined = await this.dependencies.noteAbsorb.loadCard(
        workspaceRoot,
        'character',
        relation.target,
      );
      names.set(relation.target, target?.name ?? relation.target);
    }

    return names;
  }

  private async loadUpcomingScenes(
    workspaceRoot: StoryUri,
    tuning: InterviewTuning,
    sceneRequest: InterviewSceneRequest,
  ): Promise<SceneFile[]> {
    const listed: SceneListItem[] = await this.dependencies.sceneSidebar.list(workspaceRoot);
    const hasRequestedStems: boolean = (sceneRequest.sceneStems ?? []).length > 0;
    const chosen: SceneListItem[] =
      sceneRequest.shouldAskUntilDecided === true && !hasRequestedStems
        ? orderScenesUpcomingFirst(listed)
        : chooseUpcomingScenes(listed, tuning.upcomingScenes, sceneRequest.sceneStems);
    const scenes: SceneFile[] = [];

    for (const item of chosen) {
      scenes.push(
        await this.dependencies.scenes.readByUri(scenePath(workspaceRoot, item.stem)),
      );
    }

    return scenes;
  }

  private async ensureAxes(
    workspaceRoot: StoryUri,
    cardType: BibleSubjectKind,
    project: StoryboardProject,
    scenes: readonly SceneFile[],
    tuning: InterviewTuning,
    ai: StoryboardAiService,
    attribution: UsageAttribution,
  ): Promise<readonly InterviewAxis[]> {
    const file: InterviewAxesFile = await this.dependencies.interviews.loadAxes(workspaceRoot);
    const existing: InterviewAxisSet | undefined = file[cardType];
    if (existing !== undefined && existing.axes.length > 0) {
      return existing.axes;
    }

    const synopsis: OutlineSynopsis | undefined = await this.dependencies.outline.loadSynopsis(workspaceRoot);
    const proposed: InterviewAxis[] = await ai.proposeInterviewAxes(
      {
        cardType,
        genre: project.setting?.genre,
        audience: project.setting?.audience,
        concept: project.setting?.concept ?? project.setting?.description,
        synopsis: synopsis === undefined ? undefined : [synopsis.logline, synopsis.tone].filter(Boolean).join(' / '),
        prohibitions: project.setting?.prohibitions ?? [],
        existingAxes: [],
        scenes: scenes.map(describeSceneKind),
        maxAxes: tuning.axesPerCardType,
      },
      { attribution },
    );
    const axes: InterviewAxis[] = proposed.slice(0, tuning.axesPerCardType);
    if (axes.length === 0) {
      throw new Error('인터뷰 축을 만들지 못했습니다. 작품 계약(장르·컨셉)을 채우고 다시 시도하세요.');
    }

    await this.dependencies.interviews.saveAxes(workspaceRoot, {
      ...file,
      [cardType]: {
        generatedAt: this.dependencies.now().toISOString(),
        contractHash: computeInterviewContractHash(project.setting),
        axes,
      },
    });

    return axes;
  }

  private async ensureSceneAxisScope(
    workspaceRoot: StoryUri,
    cardType: BibleSubjectKind,
    scenes: readonly SceneFile[],
    caller: { readonly ai: StoryboardAiService; readonly attribution: UsageAttribution },
  ): Promise<InterviewSceneAxisScope> {
    const file: InterviewAxesFile = await this.dependencies.interviews.loadAxes(workspaceRoot);
    const set: InterviewAxisSet | undefined = file[cardType];
    const unjudged: SceneFile[] = scenes.filter(
      (scene) => (scene.card.beats ?? []).length > 0 && !isSceneJudgedForAxes(set, scene),
    );
    if (set === undefined || unjudged.length === 0) {
      return readSceneAxisScope(set, scenes);
    }

    const judged: Record<string, InterviewSceneAxes> = await this.judgeSceneAxes(workspaceRoot, cardType, set, unjudged, caller);
    const updated: InterviewAxisSet = { ...set, sceneAxes: { ...set.sceneAxes, ...judged } };
    await this.dependencies.interviews.saveAxes(workspaceRoot, { ...file, [cardType]: updated });

    return readSceneAxisScope(updated, scenes);
  }

  private async judgeSceneAxes(
    workspaceRoot: StoryUri,
    cardType: BibleSubjectKind,
    set: InterviewAxisSet,
    scenes: readonly SceneFile[],
    caller: { readonly ai: StoryboardAiService; readonly attribution: UsageAttribution },
  ): Promise<Record<string, InterviewSceneAxes>> {
    const synopsis: OutlineSynopsis | undefined = await this.dependencies.outline.loadSynopsis(workspaceRoot);
    const judged: Record<string, InterviewSceneAxes> = {};

    for (let start: number = 0; start < scenes.length; start += scenesPerAxisScopeRequest) {
      const batch: readonly SceneFile[] = scenes.slice(start, start + scenesPerAxisScopeRequest);
      const axisIdsByStem: Map<string, string[]> = await caller.ai.judgeInterviewAxisScenes(
        {
          cardType,
          synopsis: synopsis?.logline,
          axes: set.axes,
          scenes: batch.map((scene) => ({
            stem: scene.stem,
            title: scene.card.title,
            beats: (scene.card.beats ?? []).map((beat) => sceneBeatText(beat)),
          })),
        },
        { attribution: caller.attribution },
      );
      for (const scene of batch) {
        const axisIds: string[] | undefined = axisIdsByStem.get(scene.stem);
        if (axisIds === undefined) {
          this.dependencies.logger.warn(`인터뷰 축이 맞는 장면을 판정하지 못했습니다: ${scene.stem} (모든 축을 묻고 다음에 다시 판정합니다)`);
          continue;
        }
        judged[scene.stem] = { sceneHash: computeInterviewSceneHash(scene), axisIds };
      }
    }

    return judged;
  }

  private async ensureWorkingModel(
    workspaceRoot: StoryUri,
    card: StoryboardCard,
    cardType: BibleSubjectKind,
    sessionId: string,
  ): Promise<InterviewWorkingModel> {
    const cardHash: string = computeInterviewCardHash(card);
    const existing: InterviewWorkingModel | undefined =
      await this.dependencies.interviews.loadWorkingModel(workspaceRoot, card.id);

    if (existing !== undefined) {
      return existing.cardHash === cardHash ? existing : { ...existing, cardHash, writtenStreak: 0 };
    }

    const fresh: InterviewWorkingModel = {
      version: 1,
      cardId: card.id,
      cardType,
      cardHash,
      summary: serializeCard(card),
      tallies: emptyTallies,
      records: [],
      writtenStreak: 0,
      distilledThrough: 0,
    };
    await this.dependencies.interviews.saveWorkingModel(workspaceRoot, fresh);
    void sessionId;

    return fresh;
  }

  private async ensureCardAnswers(context: InterviewContext): Promise<InterviewContext> {
    const cardHash: string = computeInterviewCardHash(context.card);
    if (context.model.cardAnswers?.cardHash === cardHash) {
      return context;
    }

    const valueIdByAxis: Record<string, string> = await context.ai.findInterviewCardAnswers(
      {
        cardType: context.cardType,
        name: context.card.name,
        cardText: serializeCard(context.card),
        axes: context.axes,
      },
      { attribution: context.attribution },
    );
    const model: InterviewWorkingModel = { ...context.model, cardAnswers: { cardHash, valueIdByAxis } };
    await this.dependencies.interviews.saveWorkingModel(context.workspaceRoot, model);

    return { ...context, model };
  }
}
