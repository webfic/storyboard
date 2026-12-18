import {
  type Background,
  type BeatAside,
  type SceneGrounding,
  joinCardText,
} from '@storyboard/story-format';
import {
  craftContractLines,
  narrationStyleLines,
  proseConventionLines,
  sceneGroundingLines,
  voiceStyleLines,
  type StyleDirective,
  type PromptVariantId,
} from '@storyboard/story-contracts';
import { type CatchphraseBudget, describeCatchphraseBudget } from '@storyboard/story-model';
import { personaCatchphraseView } from '#ai/prompts/characterCatchphrases';
import { personaKnowledgeView } from '#ai/prompts/characterKnowledge';
import { personaSpeechView } from '#ai/prompts/characterSpeech';
import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface SceneSkeletonInput {
  readonly narrativeSource: string;
  readonly design?: string;
  readonly personas: ReadonlyMap<string, string>;
  readonly catchphrases?: ReadonlyMap<string, readonly string[]>;
  readonly catchphraseBudgets?: readonly CatchphraseBudget[];
  readonly characterKnowledge?: ReadonlyMap<string, readonly string[]>;
  readonly speechToOthers?: ReadonlyMap<string, readonly string[]>;
  readonly background: Background;
  readonly backgroundConflicts?: readonly string[];
  readonly previousContext?: string;
  readonly endState?: string;
  readonly grounding?: SceneGrounding;
  readonly style?: StyleDirective;
  readonly targetLength?: number;
  readonly retryReasons?: readonly string[];
  readonly plannedBreaks?: boolean;
  readonly asides?: readonly BeatAside[];
  readonly hasOffscreen?: boolean;
  readonly priorSkeleton?: string;
  readonly nextBeat?: string;
  readonly withheldAddressTerms?: readonly string[];
  readonly coinedAddressNotes?: readonly string[];
  readonly castFacts?: readonly string[];
}

export const SceneSkeletonPrompt: PromptModule<
  [input: SceneSkeletonInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneSkeleton'),
  build(input: SceneSkeletonInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    const style: StyleDirective | undefined = input.style;
    const hasLayout: boolean = (input.background.layout ?? []).length > 0;
    const hasRules: boolean = (input.background.rules ?? []).length > 0;

    return renderPrompt('sceneSkeleton', variant, {
      view: {
        targetLength: input.targetLength ? input.targetLength.toLocaleString() : undefined,
        design: input.design,
        endState: input.endState,
        hasRetryReasons: input.retryReasons !== undefined && input.retryReasons.length > 0,
        retryReasons: input.retryReasons?.join(' / '),
        priorSkeleton: input.priorSkeleton,
        nextBeat: input.nextBeat,
        backgroundDescription: joinCardText(input.background.description),
        hasPlaceFacts: hasLayout || hasRules,
        hasLayout,
        layout: input.background.layout ?? [],
        hasRules,
        rules: input.background.rules ?? [],
        hasBackgroundConflicts: (input.backgroundConflicts ?? []).length > 0,
        backgroundConflicts: input.backgroundConflicts ?? [],
        hasPersonas: input.personas.size > 0,
        personas: Array.from(input.personas.entries()).map(([name, persona]) => ({
          name,
          persona,
          ...personaCatchphraseView(name, input.catchphrases),
          ...personaKnowledgeView(name, input.characterKnowledge),
          ...personaSpeechView(name, input.speechToOthers),
        })),
        previousContext: input.previousContext,
        narrativeSource: input.narrativeSource,
        plannedBreaks: input.plannedBreaks === true,
        hasPastBeats: input.asides?.includes('past') === true,
        hasMeanwhileBeats: input.asides?.includes('meanwhile') === true,
        hasOffscreen: input.hasOffscreen === true,
        hasWithheldAddressTerms: (input.withheldAddressTerms ?? []).length > 0,
        withheldAddressTerms: input.withheldAddressTerms ?? [],
        hasCatchphraseLimits: (input.catchphraseBudgets ?? []).length > 0,
        catchphraseLimits: (input.catchphraseBudgets ?? []).map(describeCatchphraseBudget),
        hasCastFacts: (input.castFacts ?? []).length > 0,
        castFacts: input.castFacts ?? [],
        hasCoinedAddressNotes: (input.coinedAddressNotes ?? []).length > 0,
        coinedAddressNotes: input.coinedAddressNotes ?? [],
      },
      partials: {
        proseConventions: proseConventionLines(style?.narration?.tense).join('\n'),
        voiceStyle: (style
          ? [...narrationStyleLines(style.narration), ...voiceStyleLines(style)]
          : []
        ).join('\n'),
        craftContract: craftContractLines(style?.craftContract).join('\n'),
        grounding: sceneGroundingLines(input.grounding).join('\n'),
      },
    });
  },
};
