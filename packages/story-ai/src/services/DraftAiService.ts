import type { GenerateTextOptions } from '#ai/services/aiServiceTypes';

export interface ContinuityCheckOptions extends GenerateTextOptions {
  readonly hasSceneMarkers?: boolean;
  readonly secrets?: readonly string[];
}
import { AiTextGateway } from '#ai/services/AiTextGateway';
import {
  markSecretIssue,
  toContinuityIssue,
  toGrammarIssue,
  toPromptMessages,
  type ContinuityIssue,
  type GrammarIssue,
} from '#ai/services/aiResponseCoercion';
import { ContinuityCheckPrompt } from '#ai/prompts/continuityCheck';
import { DraftConsistencyPrompt } from '#ai/prompts/draftConsistency';
import { DraftAugmentPrompt, type DraftAugmentInput } from '#ai/prompts/draftAugment';
import { DraftCritiquePrompt, type DraftCritiqueInput } from '#ai/prompts/draftCritique';
import { DraftCondensePrompt, type DraftCondenseInput } from '#ai/prompts/draftCondense';
import { DraftExpansionPrompt } from '#ai/prompts/draftExpansion';
import {
  DraftParagraphRevisionPrompt,
  type DraftParagraphRevisionInput,
} from '#ai/prompts/draftParagraphRevision';
import { DraftRevisionPrompt, type DraftRevisionInput } from '#ai/prompts/draftRevision';
import { GrammarCheckPrompt } from '#ai/prompts/grammarCheck';
import { InlineCompletionPrompt } from '#ai/prompts/inlineCompletion';
import { SceneCoveragePrompt } from '#ai/prompts/sceneCoverage';
import { BeatLocationPrompt } from '#ai/prompts/beatLocation';
import { StoryStateUpdatePrompt, type StoryStateUpdateInput } from '#ai/prompts/storyStateUpdate';
import type { PromptArtifact, PromptConfig } from '#ai/prompts/types';
import {
  type PromptVariantId,
  type AiGenerateResponse,
  type AiTaskName,
  AiProviderError,
  coerceCritiqueIssues,
  type DraftCritiqueIssue,
  coerceSceneCoverage,
  coerceBeatParagraphs,
  coerceParagraphRewrites,
  type ParagraphRewrite,
  type SceneCoverageIssue,
  coerceStoryStateUpdate,
  type StoryStateUpdateItem,
  parseJsonArray,
  truncatedReviewMessage,
} from '@storyboard/story-contracts';

export type InlineCompletionContext = {
  readonly activeCharacter?: string;
  readonly background?: string;
  readonly sceneIntent?: string;
};

export type DraftExpansionContext = {
  readonly activeCharacter?: string;
  readonly background?: string;
};

function refuseTruncatedReview(response: AiGenerateResponse): void {
  if (response.isTruncated === true) {
    throw new AiProviderError(
      'generation-failed',
      response.providerId,
      truncatedReviewMessage(response.providerId),
    );
  }
}

export interface DraftRevisionAnswer {
  readonly text: string;
  readonly isTruncated: boolean;
}

export class DraftAiService {
  public constructor(private readonly gateway: AiTextGateway) {}

  public async checkGrammar(
    body: string,
    options: GenerateTextOptions = {},
  ): Promise<GrammarIssue[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('grammarCheck', options);
    const prompt: PromptArtifact = GrammarCheckPrompt.build(body, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'grammarCheck',
      prompt,
      GrammarCheckPrompt.config,
      options,
    );
    const parsedArray: unknown[] | null = parseJsonArray(response.text);

    return parsedArray ? parsedArray.flatMap((value) => toGrammarIssue(value)) : [];
  }

  public async checkContinuity(
    body: string,
    facts: readonly string[],
    options: ContinuityCheckOptions = {},
  ): Promise<ContinuityIssue[]> {
    const secrets: readonly string[] = options.secrets ?? [];
    if (facts.length === 0 && secrets.length === 0) return [];

    const variant: PromptVariantId = this.gateway.resolvePromptVariant('continuityCheck', options);
    const prompt: PromptArtifact = ContinuityCheckPrompt.build(
      body,
      facts,
      variant,
      options.hasSceneMarkers,
      secrets,
    );
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'continuityCheck',
      prompt,
      ContinuityCheckPrompt.config,
      options,
    );
    refuseTruncatedReview(response);
    const parsedArray: unknown[] | null = parseJsonArray(response.text);

    const issues: ContinuityIssue[] = parsedArray ? parsedArray.flatMap((value) => toContinuityIssue(value)) : [];
    return issues.map((issue) => markSecretIssue(issue, secrets));
  }

  public async checkConsistency(
    body: string,
    facts: readonly string[],
    options: GenerateTextOptions = {},
  ): Promise<ContinuityIssue[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftConsistency', options);
    const prompt: PromptArtifact = DraftConsistencyPrompt.build(body, facts, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftConsistency',
      prompt,
      DraftConsistencyPrompt.config,
      options,
    );
    refuseTruncatedReview(response);
    const parsedArray: unknown[] | null = parseJsonArray(response.text);

    return parsedArray ? parsedArray.flatMap((value) => toContinuityIssue(value)) : [];
  }

  public async checkSceneCoverage(
    beats: readonly string[],
    draft: string,
    options: GenerateTextOptions = {},
  ): Promise<SceneCoverageIssue[]> {
    if (beats.length === 0) return [];

    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneCoverage', options);
    const prompt: PromptArtifact = SceneCoveragePrompt.build(beats, draft, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'sceneCoverage',
      prompt,
      SceneCoveragePrompt.config,
      options,
    );

    return coerceSceneCoverage(response.text, beats.length);
  }

  public async locateBeatParagraphs(
    beats: readonly string[],
    numberedParagraphs: string,
    paragraphCount: number,
    options: GenerateTextOptions = {},
  ): Promise<ReadonlyMap<number, number>> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('beatLocation', options);
    const prompt: PromptArtifact = BeatLocationPrompt.build(beats, numberedParagraphs, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'beatLocation',
      prompt,
      BeatLocationPrompt.config,
      options,
    );

    return coerceBeatParagraphs(response.text, beats.length, paragraphCount);
  }

  public async updateStoryState(
    input: StoryStateUpdateInput,
    options: GenerateTextOptions = {},
  ): Promise<StoryStateUpdateItem[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('storyStateUpdate', options);
    const prompt: PromptArtifact = StoryStateUpdatePrompt.build(input, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'storyStateUpdate',
      prompt,
      StoryStateUpdatePrompt.config,
      options,
    );

    return coerceStoryStateUpdate(response.text);
  }

  public async completeInline(
    prefix: string,
    context: InlineCompletionContext = {},
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('inlineCompletion', options);
    const prompt: PromptArtifact = InlineCompletionPrompt.build(prefix, context, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'inlineCompletion',
      prompt,
      InlineCompletionPrompt.config,
      options,
    );

    return response.text.trim();
  }

  public async expandDraft(
    selection: string,
    context: DraftExpansionContext = {},
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftExpansion', options);
    const prompt: PromptArtifact = DraftExpansionPrompt.build(selection, context, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftExpansion',
      prompt,
      DraftExpansionPrompt.config,
      options,
    );

    return response.text.trim();
  }

  public async critiqueDraft(
    input: DraftCritiqueInput,
    options: GenerateTextOptions = {},
  ): Promise<DraftCritiqueIssue[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftCritique', options);
    const prompt: PromptArtifact = DraftCritiquePrompt.build(input, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftCritique',
      prompt,
      DraftCritiquePrompt.config,
      options,
    );
    refuseTruncatedReview(response);

    return coerceCritiqueIssues(response.text);
  }

  public async reviseDraft(
    input: DraftRevisionInput,
    options: GenerateTextOptions = {},
  ): Promise<DraftRevisionAnswer> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftRevision', options);
    const prompt: PromptArtifact = DraftRevisionPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftRevision',
      prompt,
      DraftRevisionPrompt.config,
      options,
    );

    return { text: response.text.trim(), isTruncated: response.isTruncated === true };
  }

  public async reviseDraftParagraphs(
    input: DraftParagraphRevisionInput,
    options: GenerateTextOptions = {},
  ): Promise<ParagraphRewrite[] | undefined> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftRevision', options);
    const prompt: PromptArtifact = DraftParagraphRevisionPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftRevision',
      prompt,
      DraftParagraphRevisionPrompt.config,
      options,
    );

    return response.isTruncated === true
      ? undefined
      : coerceParagraphRewrites(response.text, input.paragraphCount);
  }

  public async condenseDraft(
    input: DraftCondenseInput,
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftRevision', options);
    const prompt: PromptArtifact = DraftCondensePrompt.build(input, variant);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftRevision',
      prompt,
      DraftCondensePrompt.config,
      options,
    );

    return response.text.trim();
  }

  public async augmentDraft(
    input: DraftAugmentInput,
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('draftAugment', options);
    const prompt: PromptArtifact = DraftAugmentPrompt.build(input, variant, options.styleDirective);
    const response: AiGenerateResponse = await this.generateWithDefaults(
      'draftAugment',
      prompt,
      DraftAugmentPrompt.config,
      options,
    );

    return response.text.trim();
  }

  private async generateWithDefaults(
    taskName: AiTaskName,
    prompt: PromptArtifact,
    config: PromptConfig,
    options: GenerateTextOptions,
  ): Promise<AiGenerateResponse> {
    return this.gateway.generate(taskName, toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? config.temperature,
      maxTokens: options.maxTokens ?? config.maxTokens,
      reasoningEffort: options.reasoningEffort ?? config.reasoningEffort,
    });
  }
}
