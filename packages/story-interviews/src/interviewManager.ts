import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { SceneNarrationResolver } from '@storyboard/story-drafts';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { ConfigBridge } from '@storyboard/story-settings';
import type { IQuestionStrategy } from '#interviews/ports/questionStrategy';
import { InterviewRepository } from '#interviews/stores/interviewRepository';
import { BackgroundInterviewStrategy } from '#interviews/useCases/backgroundInterviewStrategy';
import { CharacterInterviewStrategy } from '#interviews/useCases/characterInterviewStrategy';
import {
  type DescribeInterviewCoverageRequest,
  DescribeInterviewCoverageUseCase,
} from '#interviews/useCases/describeInterviewCoverageUseCase';
import { InterviewSessionProtocol } from '#interviews/useCases/interviewSessionProtocol';
import { NarratorInterviewStrategy } from '#interviews/useCases/narratorInterviewStrategy';
import type {
  InterviewAnswerRequest,
  InterviewConfirmRequest,
  InterviewOpenSession,
  InterviewResumeRequest,
  InterviewSessionRequest,
  InterviewStartRequest,
  InterviewStartResult,
  ReactionInterviewStrategyDependencies,
} from '#interviews/useCases/reactionInterviewStrategy';
import type {
  ICardSidebarRepository,
  INoteAbsorbRepository,
  IOutlineRepository,
  IProjectRepository,
  ISceneSidebarRepository,
  InterviewAnswerOutcome,
  InterviewAxesFile,
  InterviewCardCoverage,
  InterviewCardKind,
  InterviewQuestion,
  InterviewSessionSummary,
  StoryUri,
} from '@storyboard/story-model';

export interface InterviewManagerDependencies {
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly sceneSidebar: ISceneSidebarRepository;
  readonly cardSidebar: ICardSidebarRepository;
  readonly project: IProjectRepository;
  readonly outline: IOutlineRepository;
  readonly noteAbsorb: INoteAbsorbRepository;
  readonly sceneNarration: SceneNarrationResolver;
}

export class InterviewManager {
  private readonly interviewRepository: InterviewRepository;
  private readonly interviewSessionProtocol: InterviewSessionProtocol;
  private readonly describeInterviewCoverageUseCase: DescribeInterviewCoverageUseCase;

  public constructor(dependencies: InterviewManagerDependencies) {
    const { fileSystem, configBridge, cards, scenes, sceneSidebar, cardSidebar, noteAbsorb } =
      dependencies;

    this.interviewRepository = new InterviewRepository({ caches: dependencies.caches, cards });
    this.interviewSessionProtocol = new InterviewSessionProtocol({
      cards,
      strategies: this.createStrategies(dependencies),
    });
    this.describeInterviewCoverageUseCase = new DescribeInterviewCoverageUseCase({
      fileSystem,
      configBridge,
      scenes,
      sceneSidebar,
      cardSidebar,
      noteAbsorb,
      interviews: this.interviewRepository,
    });
  }

  public start(request: InterviewStartRequest): Promise<InterviewStartResult> {
    return this.interviewSessionProtocol.start(request);
  }

  public findOpenSession(request: InterviewResumeRequest): Promise<InterviewOpenSession | undefined> {
    return this.interviewSessionProtocol.findOpenSession(request);
  }

  public abandon(request: InterviewSessionRequest): Promise<void> {
    return this.interviewSessionProtocol.abandon(request);
  }

  public next(request: InterviewSessionRequest): Promise<InterviewQuestion | undefined> {
    return this.interviewSessionProtocol.next(request);
  }

  public answer(request: InterviewAnswerRequest): Promise<InterviewAnswerOutcome> {
    return this.interviewSessionProtocol.answer(request);
  }

  public confirm(request: InterviewConfirmRequest): Promise<void> {
    return this.interviewSessionProtocol.confirm(request);
  }

  public finish(request: InterviewSessionRequest): Promise<InterviewSessionSummary> {
    return this.interviewSessionProtocol.finish(request);
  }

  public describeCoverage(
    request: DescribeInterviewCoverageRequest,
  ): Promise<InterviewCardCoverage[]> {
    return this.describeInterviewCoverageUseCase.execute(request);
  }

  public readAxes(workspaceRoot: StoryUri): Promise<InterviewAxesFile> {
    return this.interviewRepository.loadAxes(workspaceRoot);
  }

  private createStrategies(
    dependencies: InterviewManagerDependencies,
  ): Readonly<Record<InterviewCardKind, IQuestionStrategy>> {
    const { logger, configBridge, aiGateway, cards, scenes, sceneSidebar, project } = dependencies;
    const interviews: InterviewRepository = this.interviewRepository;
    const sceneNarration: SceneNarrationResolver = dependencies.sceneNarration;
    const reactionDependencies: ReactionInterviewStrategyDependencies = {
      logger,
      configBridge,
      cards,
      aiGateway,
      scenes,
      sceneSidebar,
      project,
      outline: dependencies.outline,
      cardSidebar: dependencies.cardSidebar,
      noteAbsorb: dependencies.noteAbsorb,
      interviews,
      sceneNarration,
    };

    return {
      character: new CharacterInterviewStrategy(reactionDependencies),
      background: new BackgroundInterviewStrategy(reactionDependencies),
      narrator: new NarratorInterviewStrategy({
        logger,
        configBridge,
        cards,
        aiGateway,
        scenes,
        sceneSidebar,
        project,
        interviews,
        sceneNarration,
      }),
    };
  }
}
