import type {
  InterviewQuestionActor,
  InterviewQuestionAxis,
  InterviewQuestionDraft,
  InterviewQuestionInput,
  InterviewRelationSpeechQuestion,
} from '@storyboard/story-ai';
import {
  getStoryboardProjectPaths,
  NarrationError,
  type CharacterCard,
  type CharacterRelation,
  type InterviewAxis,
  type InterviewBeatSituation,
  type NarrationDirective,
  type SceneFile,
  type StoryboardCard,
  type StoryboardProjectPaths,
  type StoryUri,
} from '@storyboard/story-model';

import { SceneNarrationResolver } from '#engine/application/drafts/sceneNarrationResolver';
import type { InterviewContext } from '#engine/application/interviews/interviewContextLoader';
import {
  describeBeatSituation,
  unseenValueIds,
} from '#engine/application/interviews/interviewCoverage';
import {
  collectAbsentPartnerTerms,
  describeBeatActor,
  describePartnerFacts,
  describePresence,
  type InterviewPartner,
} from '#engine/application/interviews/interviewPresence';
import { describeRecordAnswer } from '#engine/application/interviews/interviewRecords';
import {
  collectRelationSpeechByTarget,
  describeRelationSpeech,
} from '#engine/application/interviews/interviewRelationSpeech';
import { describeSceneKind } from '#engine/application/interviews/interviewSceneDescription';
import { CatchphraseRule } from '#engine/application/interviews/optionRules/catchphraseRule';
import { EarlyAddressTermRule } from '#engine/application/interviews/optionRules/earlyAddressTermRule';
import { PresentPeopleRule } from '#engine/application/interviews/optionRules/presentPeopleRule';
import type { IQuestionOptionRule } from '#engine/application/interviews/optionRules/questionOptionRule';
import type { INoteAbsorbRepository } from '#engine/application/notes/noteAbsorbRepository';
import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { WorkspaceScenes } from '#engine/persistence/bundles/workspaceScenes';
import type { WorkspaceCaches } from '#engine/persistence/cache/workspaceCaches';
import {
  extractQuotedAddressTerms,
  findBeatCoinedAddresses,
  listAddressTermsCoinedAfter,
} from '#engine/pipeline/addressTerms';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { IStoryboardLogger } from '#engine/ports/logger';

export interface RelationSpeechQuestionDraft {
  readonly target: string;
  readonly targetName: string;
  readonly draft: InterviewRelationSpeechQuestion;
}

function listOptionCatchphrases(context: InterviewContext): string[] {
  const addressTerms: string[] = [...collectRelationSpeechByTarget(context).values()].flatMap((speech) =>
    extractQuotedAddressTerms(speech),
  );
  const catchphrases: readonly string[] = context.card.type === 'character' ? (context.card.catchphrases ?? []) : [];

  return catchphrases.filter((phrase) => phrase.trim().length > 0 && !addressTerms.includes(phrase.trim()));
}

function listAddressTermsCoinedLaterInScene(
  context: InterviewContext,
  situation: InterviewBeatSituation | undefined,
): string[] {
  const scene: SceneFile | undefined = context.scenes.find(
    (candidate) => candidate.stem === situation?.sceneStem,
  );
  if (situation === undefined || scene === undefined) {
    return [];
  }

  const characters: CharacterCard[] = context.characters.filter(
    (card): card is CharacterCard => card.type === 'character',
  );
  return listAddressTermsCoinedAfter(
    findBeatCoinedAddresses(scene.card?.beats ?? [], characters),
    situation.beatIndex,
  );
}

function listInterviewPartners(context: InterviewContext): InterviewPartner[] {
  const speechByTarget: Map<string, string> = collectRelationSpeechByTarget(context);
  const relations: readonly CharacterRelation[] =
    context.card.type === 'character' ? (context.card.relations ?? []) : [];

  return relations.flatMap((relation): InterviewPartner[] => {
    const partner: StoryboardCard | undefined = context.characters.find((card) => card.id === relation.target);
    return partner === undefined ? [] : [{ card: partner, speech: speechByTarget.get(relation.target) }];
  });
}

export interface InterviewQuestionWriterDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly noteAbsorb: INoteAbsorbRepository;
}

export class InterviewQuestionWriter {
  public constructor(private readonly dependencies: InterviewQuestionWriterDependencies) {}

  public async draftQuestion(
    context: InterviewContext,
    openAxes: readonly InterviewAxis[],
    nextBeat: InterviewBeatSituation | undefined,
  ): Promise<InterviewQuestionDraft | undefined> {
    const input: InterviewQuestionInput = this.buildQuestionInput(
      context,
      openAxes,
      nextBeat,
      await this.describeActor(context, nextBeat),
    );
    const optionRules: readonly IQuestionOptionRule[] = this.createOptionRules(context, input, nextBeat);
    const draft: InterviewQuestionDraft | undefined = await context.ai.askInterviewQuestion(input, {
      attribution: context.attribution,
    });
    const shouldAskAgain: boolean = draft !== undefined && optionRules.some((rule) => rule.isBrokenBy(draft));
    if (draft === undefined || !shouldAskAgain) {
      return draft;
    }

    const redrawn: InterviewQuestionDraft | undefined = await context.ai.askInterviewQuestion(input, {
      attribution: context.attribution,
    });
    return optionRules.reduce(
      (kept: InterviewQuestionDraft, rule: IQuestionOptionRule): InterviewQuestionDraft => rule.keepAllowedOptions(kept),
      redrawn ?? draft,
    );
  }

  public async draftRelationSpeechQuestion(
    workspaceRoot: StoryUri,
    context: InterviewContext,
    target: string,
  ): Promise<RelationSpeechQuestionDraft | undefined> {
    const targetCard: StoryboardCard | undefined = await this.dependencies.noteAbsorb.loadCard(
      workspaceRoot,
      'character',
      target,
    );
    const currentSpeech: string | undefined =
      context.card.type === 'character'
        ? (context.card.relations ?? []).find((relation) => relation.target === target)?.speech
        : undefined;
    const draft: InterviewRelationSpeechQuestion | undefined = await context.ai.askRelationSpeech(
      {
        name: context.card.name,
        catchphrases: context.card.type === 'character' ? (context.card.catchphrases ?? []) : [],
        targetId: target,
        targetName: targetCard?.name ?? target,
        targetAliases: targetCard?.aliases ?? [],
        ...(currentSpeech === undefined ? {} : { currentSpeech }),
        scenes: context.scenes.map(describeSceneKind),
        optionCount: context.tuning.optionCount,
      },
      { attribution: context.attribution },
    );
    if (draft === undefined) {
      this.dependencies.logger.warn(`${targetCard?.name ?? target}에 대한 호칭 질문을 만들지 못해 건너뜁니다.`);
      return undefined;
    }

    return { target, targetName: targetCard?.name ?? target, draft };
  }

  private createOptionRules(
    context: InterviewContext,
    input: InterviewQuestionInput,
    nextBeat: InterviewBeatSituation | undefined,
  ): IQuestionOptionRule[] {
    const absentTerms: string[] =
      nextBeat === undefined
        ? []
        : collectAbsentPartnerTerms({
            subject: context.card,
            situation: nextBeat,
            partners: listInterviewPartners(context),
          });

    return [
      new PresentPeopleRule({ logger: this.dependencies.logger, absentTerms }),
      new CatchphraseRule({ catchphrases: input.catchphrases }),
      new EarlyAddressTermRule({ logger: this.dependencies.logger, withheldTerms: input.withheldAddressTerms ?? [] }),
    ];
  }

  private async describeActor(
    context: InterviewContext,
    nextBeat: InterviewBeatSituation | undefined,
  ): Promise<InterviewQuestionActor | undefined> {
    if (nextBeat === undefined || context.cardType !== 'character') {
      return undefined;
    }

    return describeBeatActor({
      subject: context.card,
      situation: nextBeat,
      focalRef: await this.resolveSceneFocal(context, nextBeat.sceneStem),
      characters: context.characters,
    });
  }

  private async resolveSceneFocal(context: InterviewContext, sceneStem: string): Promise<string | undefined> {
    const scene: SceneFile | undefined = context.scenes.find((candidate) => candidate.stem === sceneStem);
    if (scene === undefined) {
      return undefined;
    }

    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(context.workspaceRoot);
    const resolver: SceneNarrationResolver = new SceneNarrationResolver(
      this.dependencies.fileSystem,
      this.dependencies.cards,
      this.dependencies.scenes,
      this.dependencies.caches,
    );
    try {
      const narration: NarrationDirective | undefined = await resolver.resolveNarration(
        paths,
        scene,
        context.project,
        await resolver.readChapterDefaults(paths, scene.order),
      );

      return narration?.focal;
    } catch (error) {
      return this.askWithoutFocalWhenNarratorIsMissing(error, sceneStem);
    }
  }

  private askWithoutFocalWhenNarratorIsMissing(error: unknown, sceneStem: string): undefined {
    if (!(error instanceof NarrationError)) {
      throw error;
    }

    this.dependencies.logger.warn(`${sceneStem}: ${error.message} 초점 인물 없이 묻습니다.`);
    return undefined;
  }

  private buildQuestionInput(
    context: InterviewContext,
    openAxes: readonly InterviewAxis[],
    nextBeat: InterviewBeatSituation | undefined,
    actor: InterviewQuestionActor | undefined,
  ): InterviewQuestionInput {
    const { model, tuning } = context;
    const firstOpenAxis: InterviewAxis = openAxes[0] as InterviewAxis;
    const askedAxes: readonly InterviewAxis[] = nextBeat === undefined ? [firstOpenAxis] : openAxes;

    return {
      cardType: context.cardType,
      name: context.card.name,
      genre: context.project.setting?.genre,
      summary: model.summary,
      relationSpeech: describeRelationSpeech(context),
      catchphrases: listOptionCatchphrases(context),
      partners: context.card.type === 'character' ? describePartnerFacts(context.card, nextBeat, context.characters) : [],
      withheldAddressTerms: listAddressTermsCoinedLaterInScene(context, nextBeat),
      axes: askedAxes.map(
        (axis): InterviewQuestionAxis => ({
          ...axis,
          unseenValueIds: unseenValueIds(model.tallies, axis),
        }),
      ),
      situation:
        nextBeat === undefined
          ? `${firstOpenAxis.label}이(가) 드러나는 상황을 하나 세워 물어라.`
          : describeBeatSituation(nextBeat),
      ...(nextBeat === undefined
        ? {}
        : { presence: describePresence(nextBeat, context.scenes, context.characters) }),
      ...(actor === undefined ? {} : { actor }),
      isOffBeat: nextBeat === undefined,
      priorAnswers: model.records
        .map((record) => describeRecordAnswer(record, context.axes))
        .filter((line): line is string => line !== undefined)
        .slice(-6),
      optionCount: tuning.optionCount,
      shouldExplore: tuning.explorationOptions > 0 && model.records.length > 0,
    };
  }
}
