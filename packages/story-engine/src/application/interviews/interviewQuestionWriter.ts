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
  isOptionAddressingAbsentPartner,
  type InterviewPartner,
} from '#engine/application/interviews/interviewPresence';
import { describeRecordAnswer } from '#engine/application/interviews/interviewRecords';
import {
  collectRelationSpeechByTarget,
  describeRelationSpeech,
} from '#engine/application/interviews/interviewRelationSpeech';
import { describeSceneKind } from '#engine/application/interviews/interviewSceneDescription';
import type { INoteAbsorbRepository } from '#engine/application/notes/noteAbsorbRepository';
import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { WorkspaceScenes } from '#engine/persistence/bundles/workspaceScenes';
import type { WorkspaceCaches } from '#engine/persistence/cache/workspaceCaches';
import {
  extractQuotedAddressTerms,
  findBeatCoinedAddresses,
  listAddressTermsCoinedAfter,
} from '#engine/pipeline/addressTerms';
import { countCatchphrases } from '#engine/pipeline/catchphrases';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { IStoryboardLogger } from '#engine/ports/logger';

export interface RelationSpeechQuestionDraft {
  readonly target: string;
  readonly targetName: string;
  readonly draft: InterviewRelationSpeechQuestion;
}

const minimumQuestionOptions: number = 2;

const catchphraseOptionLimit: number = 1;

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

function isOptionUsingTerm(optionText: string, terms: readonly string[]): boolean {
  return terms.some((term) => optionText.includes(term));
}

function hasCatchphraseInTooManyOptions(draft: InterviewQuestionDraft, catchphrases: readonly string[]): boolean {
  const optionsWithCatchphrase: number = draft.options.filter(
    (option) => countCatchphrases(option.text, catchphrases).length > 0,
  ).length;

  return optionsWithCatchphrase > catchphraseOptionLimit;
}

function hasOptionAddressingAbsentPartner(
  draft: InterviewQuestionDraft,
  absentTerms: readonly string[],
): boolean {
  return draft.options.some((option) => isOptionAddressingAbsentPartner(option.text, absentTerms));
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
    const absentTerms: string[] =
      nextBeat === undefined
        ? []
        : collectAbsentPartnerTerms({
            subject: context.card,
            situation: nextBeat,
            partners: listInterviewPartners(context),
          });
    const draft: InterviewQuestionDraft | undefined = await context.ai.askInterviewQuestion(input, {
      attribution: context.attribution,
    });
    const withheldTerms: readonly string[] = input.withheldAddressTerms ?? [];
    const shouldAskAgain: boolean =
      draft !== undefined &&
      (hasOptionAddressingAbsentPartner(draft, absentTerms) ||
        hasCatchphraseInTooManyOptions(draft, input.catchphrases) ||
        draft.options.some((option) => isOptionUsingTerm(option.text, withheldTerms)));
    if (draft === undefined || !shouldAskAgain) {
      return draft;
    }

    const redrawn: InterviewQuestionDraft | undefined = await context.ai.askInterviewQuestion(input, {
      attribution: context.attribution,
    });
    return this.keepOptionsWithoutEarlyAddress(
      this.keepOptionsForPresentPeople(redrawn ?? draft, absentTerms),
      withheldTerms,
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

  private keepOptionsWithoutEarlyAddress(
    draft: InterviewQuestionDraft,
    withheldTerms: readonly string[],
  ): InterviewQuestionDraft {
    const kept: InterviewQuestionDraft['options'] = draft.options.filter(
      (option) => !isOptionUsingTerm(option.text, withheldTerms),
    );
    if (kept.length === draft.options.length) {
      return draft;
    }
    if (kept.length >= minimumQuestionOptions) {
      return { ...draft, options: kept };
    }

    this.dependencies.logger.warn(
      `인터뷰 선택지가 이 장면의 뒤 비트에서 처음 붙는 호칭(${withheldTerms.join(', ')})을 앞당겨 씁니다. 고르기 전에 확인하세요.`,
    );
    return draft;
  }

  private keepOptionsForPresentPeople(
    draft: InterviewQuestionDraft,
    absentTerms: readonly string[],
  ): InterviewQuestionDraft {
    const kept: InterviewQuestionDraft['options'] = draft.options.filter(
      (option) => !isOptionAddressingAbsentPartner(option.text, absentTerms),
    );
    if (kept.length >= minimumQuestionOptions) {
      return { ...draft, options: kept };
    }

    this.dependencies.logger.warn(
      `인터뷰 선택지가 이 자리에 없는 사람(${absentTerms.join(', ')})을 부릅니다. 고르기 전에 확인하세요.`,
    );
    return draft;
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
