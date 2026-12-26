import { wordBeatsForPrompt, type PromptBeatWording } from '#drafts/pipeline/beatWording';
import { asksForLittleNarration } from '#drafts/pipeline/leanNarration';
import type { SkeletonCallParagraphs } from '#drafts/pipeline/skeletonBeats';
import { SceneRunCheckpoints, type SceneRunState } from '#drafts/pipeline/scene/sceneRunCheckpoint';
import {
  planSceneBreaks,
  renderPlannedNarrative,
  type SceneBreakPlan,
} from '#drafts/pipeline/sceneBreakPlan';
import type { SceneCoordinateLedger } from '#drafts/pipeline/sceneCoordinates';
import { condensePreviousContext } from '#drafts/pipeline/sceneGenerationPolicies';
import {
  resolveSceneGenerationTuning,
  type ResolvedSceneGenerationTuning,
} from '#drafts/pipeline/sceneGenerationTuning';
import type {
  DialoguePolishSummary,
  RunSceneGenerationPipelineInput,
  ScenePipelineEvent,
  SceneGenerationPipelineAiService,
  SceneGenerationPipelineTaskProviders,
} from '#drafts/pipeline/sceneGenerationTypes';
import type {
  SceneDialogueRecord,
} from '@storyboard/story-model';
import {
  defaultCallLimits,
  type BackgroundFactConflict,
  type CallLimits,
  type EntityRef,
  type StyleDirective,
} from '@storyboard/story-contracts';
import {
  createEmptyBackground,
  renderSceneCardBody,
  splitSceneNarrativeSource,
  type Background,
  type ProjectFormat,
  type SceneBeat,
  type SceneCard,
  type SceneContext,
  type SceneNarrativeParts,
} from '@storyboard/story-format';

export class SceneGenerationRun implements SceneRunState {
  public readonly context: SceneContext;
  public readonly aiService: SceneGenerationPipelineAiService;
  public readonly format: ProjectFormat;
  public readonly styleDirective?: StyleDirective;
  public readonly providers: Readonly<SceneGenerationPipelineTaskProviders>;
  public readonly onProgress?: RunSceneGenerationPipelineInput['onProgress'];
  public readonly shouldCancel?: () => boolean;
  public readonly narrativeSource: string;
  public readonly wording: PromptBeatWording;
  public readonly design: string;
  public readonly isLeanNarration: boolean;
  public readonly breakPlan: SceneBreakPlan | undefined;
  public readonly tuning: ResolvedSceneGenerationTuning;
  public readonly callLimits: CallLimits;
  public readonly condensedPreviousContext: string | undefined;
  public readonly sceneRef: EntityRef;
  public readonly detectedCharacters: string[];
  public readonly checkpoints: SceneRunCheckpoints;
  public personasUsed: Map<string, string>;
  public background: Background;
  public backgroundFactConflicts: readonly BackgroundFactConflict[];
  public voiceSamples: Map<string, readonly string[]>;
  public skeleton: string;
  public sceneCoordinates: SceneCoordinateLedger;
  public polishedText: string;
  public skeletonCallParagraphs: readonly SkeletonCallParagraphs[];
  public skeletonFacts: readonly string[];
  public skeletonBeatStarts: ReadonlyMap<number, number> | undefined;
  public dialoguePolish: DialoguePolishSummary | undefined;
  public draftBody: string;
  public dialogueRecord: SceneDialogueRecord | undefined;

  private constructor(
    public readonly input: RunSceneGenerationPipelineInput,
    resolved: ResolvedExecutionContext,
  ) {
    this.context = resolved.context;
    this.aiService = resolved.aiService;
    this.format = resolved.format;
    this.styleDirective = resolved.styleDirective;
    this.providers = resolved.providers;
    this.onProgress = resolved.onProgress;
    this.shouldCancel = resolved.shouldCancel;
    this.narrativeSource = resolved.narrativeSource;
    this.wording = resolved.wording;
    this.design = resolved.design;
    this.isLeanNarration = asksForLittleNarration(resolved.context.scene.card);
    this.breakPlan = resolved.breakPlan;
    this.tuning = resolved.tuning;
    this.callLimits = input.callLimits ?? defaultCallLimits;
    this.condensedPreviousContext = resolved.condensedPreviousContext;
    this.sceneRef = resolved.sceneRef;
    this.detectedCharacters = resolved.detectedCharacters;
    this.checkpoints = new SceneRunCheckpoints(input.resumeFrom, input.onCheckpoint);
    this.personasUsed = new Map();
    this.background = createEmptyBackground('scene-default', '미정');
    this.backgroundFactConflicts = [];
    this.voiceSamples = new Map();
    this.skeleton = '';
    this.sceneCoordinates = { segments: [], isAlignedWithBreaks: true };
    this.polishedText = '';
    this.skeletonCallParagraphs = [];
    this.skeletonFacts = [];
    this.skeletonBeatStarts = undefined;
    this.dialoguePolish = undefined;
    this.draftBody = '';
    this.dialogueRecord = undefined;
  }

  public report(event: ScenePipelineEvent): void {
    this.input.observer?.onEvent(event);
  }

  public static create(input: RunSceneGenerationPipelineInput): SceneGenerationRun {
    return new SceneGenerationRun(input, resolveExecutionContext(input));
  }
}

interface ResolvedExecutionContext {
  readonly context: SceneContext;
  readonly aiService: SceneGenerationPipelineAiService;
  readonly format: ProjectFormat;
  readonly styleDirective?: StyleDirective;
  readonly providers: Readonly<SceneGenerationPipelineTaskProviders>;
  readonly onProgress?: RunSceneGenerationPipelineInput['onProgress'];
  readonly shouldCancel?: () => boolean;
  readonly narrativeSource: string;
  readonly wording: PromptBeatWording;
  readonly design: string;
  readonly breakPlan: SceneBreakPlan | undefined;
  readonly tuning: ResolvedSceneGenerationTuning;
  readonly condensedPreviousContext: string | undefined;
  readonly sceneRef: EntityRef;
  readonly detectedCharacters: string[];
}

interface SceneNarrationInputs {
  readonly body: string;
  readonly narrativeParts: SceneNarrativeParts;
  readonly wording: PromptBeatWording;
  readonly tuning: ResolvedSceneGenerationTuning;
  readonly beats: SceneBeat[];
  readonly breakPlan: SceneBreakPlan | undefined;
}

function resolveExecutionContext(input: RunSceneGenerationPipelineInput): ResolvedExecutionContext {
  const {
    context,
    aiService,
    format,
    styleDirective,
    previousContext,
    providers = {},
    onProgress,
    shouldCancel,
  } = input;
  const sceneStem: string = input.sceneStem ?? input.context.scene.stem;
  const narration: SceneNarrationInputs = resolveNarrationInputs(input);
  assertSceneBodyPresent(narration.body);
  const detectedCharacters: string[] = requireCharacterNames(context);

  return {
    context,
    aiService,
    format,
    styleDirective,
    providers,
    onProgress,
    shouldCancel,
    narrativeSource: resolveNarrativeSource(narration),
    wording: narration.wording,
    design: narration.narrativeParts.design,
    breakPlan: narration.breakPlan,
    tuning: narration.tuning,
    condensedPreviousContext: condensePreviousContext(
      previousContext,
      input.useContextCondense === true,
      narration.tuning.contextCondensedMaxChars,
    ),
    sceneRef: { kind: 'scene', id: sceneStem },
    detectedCharacters,
  };
}

function resolveNarrationInputs(input: RunSceneGenerationPipelineInput): SceneNarrationInputs {
  const { context } = input;
  const body: string = context.scene.body.trim();
  const narrativeParts: SceneNarrativeParts = splitSceneNarrativeSource(
    renderNarrativeBodyWithCastNames(context) ?? body,
  );
  const tuning: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(input.tuning);
  const beats: SceneBeat[] = context.scene.card?.beats ?? [];
  const wording: PromptBeatWording = wordBeatsForPrompt(
    beats,
    castNameOf(context),
    tuning.sceneBreakTimeJumpMinutes,
  );
  const breakPlan: SceneBreakPlan | undefined = planSceneBreaks(
    beats,
    wording,
    tuning.sceneBreakTimeJumpMinutes,
  );

  return { body, narrativeParts, wording, tuning, beats, breakPlan };
}

function assertSceneBodyPresent(body: string): void {
  if (body.length === 0) {
    throw new Error(
      '씬 본문이 비어 있습니다. scene 파일에 장면 설명을 작성한 뒤 다시 시도해주세요.',
    );
  }
}

function requireCharacterNames(context: SceneContext): string[] {
  const detectedCharacters: string[] = context.characters.map((character) => character.name);
  if (detectedCharacters.length === 0) {
    throw new Error(
      '등장인물을 찾을 수 없습니다. 스크립트에 인물 이름을 포함하거나 frontmatter에 characters를 지정해주세요.',
    );
  }

  return detectedCharacters;
}

function resolveNarrativeSource(narration: SceneNarrationInputs): string {
  return narration.breakPlan === undefined
    ? narration.narrativeParts.narrative
    : renderPlannedNarrative(narration.beats, narration.breakPlan, narration.wording);
}

function castNameOf(context: SceneContext): (ref: string) => string {
  const nameById: Map<string, string> = new Map(
    context.characters.map((character) => [character.id, character.name]),
  );
  return (ref) => nameById.get(ref) ?? ref;
}

function renderNarrativeBodyWithCastNames(context: SceneContext): string | undefined {
  const card: SceneCard = context.scene.card;
  const hasCoordinates: boolean = (card?.beats ?? []).some((beat) => typeof beat !== 'string');
  if (card === undefined || !hasCoordinates) {
    return undefined;
  }

  return renderSceneCardBody(card, context.scene.summaryText, castNameOf(context));
}
