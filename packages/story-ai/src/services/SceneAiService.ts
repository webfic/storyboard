import {
  type AiGenerateResponse,
  coerceDialogueAttribution,
  coerceProofreadEdits,
  type DialogueAttribution,
  type ProofreadEdit,
  listBackgroundFactLines,
  parseJsonArray,
  coerceExpandedSceneBeats,
  coerceParagraphRewrites,
  coerceProposedChronology,
  coerceProposedOffscreenEntries,
  type ExpandedSceneBeat,
  type ParagraphRewrite,
  type ProposedChronology,
  type ProposedOffscreenEntry,
  parseJsonObject,
  readBackgroundFactConflictResponse,
  type BackgroundFactConflict,
  sceneGroundingLines,
  type PromptVariantId,
} from '@storyboard/story-contracts';
import type {
  Background,
  Character,
  ProjectFormat,
  SceneGrounding,
} from '@storyboard/story-format';
import type { GenerateTextOptions } from '#ai/services/aiServiceTypes';
import { toPromptMessages } from '#ai/services/aiResponseCoercion';
import { AiTextGateway } from '#ai/services/AiTextGateway';
import { BackgroundDescriptionPrompt } from '#ai/prompts/backgroundDescription';
import { BackgroundFactConflictsPrompt } from '#ai/prompts/backgroundFactConflicts';
import { GenreFormattingPrompt } from '#ai/prompts/genreFormatting';
import { PersonaGenerationPrompt } from '#ai/prompts/personaGeneration';
import { SceneBeatsPrompt } from '#ai/prompts/sceneBeats';
import { SceneOffscreenPrompt, type SceneOffscreenPromptInput } from '#ai/prompts/sceneOffscreen';
import { ChronologyProposalPrompt, type ChronologyProposalPromptInput } from '#ai/prompts/chronologyProposal';
import { SceneSkeletonPrompt, type SceneSkeletonInput } from '#ai/prompts/sceneSkeleton';
import { SkeletonFactsPrompt, type SkeletonFactsInput } from '#ai/prompts/skeletonFacts';
import {
  coerceBeatProposal,
  SceneBeatActorPrompt,
  type SceneBeatActorInput,
  type SceneBeatProposal,
} from '#ai/prompts/sceneBeatActor';
import {
  SceneBeatArbiterPrompt,
  splitBeatPassage,
  type SceneBeatArbiterInput,
  type SceneBeatPassage,
} from '#ai/prompts/sceneBeatArbiter';
import { parseBeatJsonObject } from '#ai/prompts/sceneBeatBlocks';
import {
  coerceBeatVerdict,
  SceneBeatJudgePrompt,
  type SceneBeatJudgeInput,
  type SceneBeatVerdict,
} from '#ai/prompts/sceneBeatJudge';
import {
  SceneDialogueAttributionPrompt,
  type SceneDialogueAttributionInput,
} from '#ai/prompts/sceneDialogueAttribution';
import { SceneProofreadPrompt, type SceneProofreadInput } from '#ai/prompts/sceneProofread';
import {
  coerceDialogueRewrites,
  SceneDialoguePolishPrompt,
  type SceneDialoguePolishInput,
  type SceneDialoguePolishResult,
} from '#ai/prompts/sceneDialoguePolish';
import {
  SceneSectionExpansionPrompt,
  type SceneSectionExpansionInput,
} from '#ai/prompts/sceneSectionExpansion';
import { SceneSectionFillPrompt, type SceneSectionFillInput } from '#ai/prompts/sceneSectionFill';
import {
  SceneSectionParagraphFixPrompt,
  type SceneSectionParagraphFixInput,
} from '#ai/prompts/sceneSectionParagraphFix';
import type { PromptArtifact } from '#ai/prompts/types';

export class SceneAiService {
  public constructor(private readonly gateway: AiTextGateway) {}

  public async proposeSceneBeats(
    input: {
      readonly sceneBody: string;
      readonly summary?: string;
      readonly grounding?: SceneGrounding;
      readonly characterNames: readonly string[];
      readonly beatCount: number;
      readonly fixedTimes?: readonly string[];
    },
    options: GenerateTextOptions = {},
  ): Promise<ExpandedSceneBeat[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneBeats', options);
    const prompt: PromptArtifact = SceneBeatsPrompt.build(
      {
        sceneBody: input.sceneBody,
        ...(input.summary === undefined ? {} : { summary: input.summary }),
        grounding: sceneGroundingLines(input.grounding),
        characterNames: input.characterNames,
        beatCount: input.beatCount,
        ...(input.fixedTimes === undefined ? {} : { fixedTimes: input.fixedTimes }),
      },
      variant,
    );
    const response: AiGenerateResponse = await this.gateway.generate('sceneBeats', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneBeatsPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneBeatsPrompt.config.maxTokens,
    });

    return coerceExpandedSceneBeats(response.text);
  }

  public async proposeSceneOffscreen(
    input: SceneOffscreenPromptInput,
    options: GenerateTextOptions = {},
  ): Promise<ProposedOffscreenEntry[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneOffscreen', options);
    const prompt: PromptArtifact = SceneOffscreenPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate('sceneOffscreen', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneOffscreenPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneOffscreenPrompt.config.maxTokens,
    });

    return coerceProposedOffscreenEntries(response.text);
  }

  public async proposeChronology(
    input: ChronologyProposalPromptInput,
    options: GenerateTextOptions = {},
  ): Promise<ProposedChronology> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('chronologyProposal', options);
    const prompt: PromptArtifact = ChronologyProposalPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate('chronologyProposal', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? ChronologyProposalPrompt.config.temperature,
      maxTokens: options.maxTokens ?? ChronologyProposalPrompt.config.maxTokens,
    });

    return coerceProposedChronology(response.text);
  }

  public async createCharacterPersona(
    character: Character,
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('personaGeneration', options);
    const prompt: PromptArtifact = PersonaGenerationPrompt.build(character, variant, options.styleDirective);
    const response: AiGenerateResponse = await this.gateway.generate(
      'personaGeneration',
      toPromptMessages(prompt),
      options,
    );

    return response.text.trim();
  }

  public async describeBackground(
    background: Background,
    options: GenerateTextOptions = {},
    recentExcerpt?: string,
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('backgroundDescription', options);
    const prompt: PromptArtifact = BackgroundDescriptionPrompt.build(background, variant, recentExcerpt);
    const response: AiGenerateResponse = await this.gateway.generate(
      'backgroundDescription',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? BackgroundDescriptionPrompt.config.temperature,
        maxTokens: options.maxTokens ?? BackgroundDescriptionPrompt.config.maxTokens,
        reasoningEffort: options.reasoningEffort ?? BackgroundDescriptionPrompt.config.reasoningEffort,
      },
    );

    return response.text.trim();
  }

  public async findBackgroundFactConflicts(
    background: Background,
    options: GenerateTextOptions = {},
  ): Promise<BackgroundFactConflict[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('backgroundFactConflicts', options);
    const prompt: PromptArtifact = BackgroundFactConflictsPrompt.build(background, variant);
    const response: AiGenerateResponse = await this.gateway.generate(
      'backgroundFactConflicts',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? BackgroundFactConflictsPrompt.config.temperature,
        maxTokens: options.maxTokens ?? BackgroundFactConflictsPrompt.config.maxTokens,
      },
    );

    return readBackgroundFactConflictResponse(
      parseJsonObject(response.text),
      listBackgroundFactLines(background),
    );
  }

  public async draftSceneSkeleton(
    input: SceneSkeletonInput,
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneSkeleton', options);
    const prompt: PromptArtifact = SceneSkeletonPrompt.build({ ...input, style: options.styleDirective }, variant);
    const response: AiGenerateResponse = await this.gateway.generate('sceneSkeleton', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneSkeletonPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneSkeletonPrompt.config.maxTokens,
    });

    return response.text.trim();
  }

  public async extractSkeletonFacts(
    input: SkeletonFactsInput,
    options: GenerateTextOptions = {},
  ): Promise<string[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('skeletonFacts', options);
    const prompt: PromptArtifact = SkeletonFactsPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate('skeletonFacts', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SkeletonFactsPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SkeletonFactsPrompt.config.maxTokens,
    });
    const parsed: unknown[] | null = parseJsonArray(response.text);

    return (parsed ?? []).flatMap((value): string[] =>
      typeof value === 'string' && value.trim().length > 0 ? [value.trim()] : [],
    );
  }

  public async polishSceneDialogue(
    input: SceneDialoguePolishInput,
    options: GenerateTextOptions = {},
  ): Promise<SceneDialoguePolishResult> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneDialoguePolish', options);
    const prompt: PromptArtifact = SceneDialoguePolishPrompt.build(
      { ...input, style: options.styleDirective },
      variant,
    );
    const response: AiGenerateResponse = await this.gateway.generate('sceneDialoguePolish', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneDialoguePolishPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneDialoguePolishPrompt.config.maxTokens,
    });

    return {
      rewrites: coerceDialogueRewrites(parseJsonArray(response.text)),
      isTruncated: response.isTruncated === true,
    };
  }

  public async proposeBeatAction(
    input: SceneBeatActorInput,
    options: GenerateTextOptions = {},
  ): Promise<SceneBeatProposal | undefined> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneBeatActor', options);
    const prompt: PromptArtifact = SceneBeatActorPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate('sceneBeatActor', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneBeatActorPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneBeatActorPrompt.config.maxTokens,
    });

    return coerceBeatProposal(parseBeatJsonObject(response.text));
  }

  public async arbitrateBeat(
    input: SceneBeatArbiterInput,
    options: GenerateTextOptions = {},
  ): Promise<SceneBeatPassage> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneBeatArbiter', options);
    const prompt: PromptArtifact = SceneBeatArbiterPrompt.build({ ...input, style: options.styleDirective }, variant);
    const response: AiGenerateResponse = await this.gateway.generate('sceneBeatArbiter', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneBeatArbiterPrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneBeatArbiterPrompt.config.maxTokens,
    });

    return splitBeatPassage(response.text);
  }

  public async judgeBeat(
    input: SceneBeatJudgeInput,
    options: GenerateTextOptions = {},
  ): Promise<SceneBeatVerdict | undefined> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneBeatJudge', options);
    const prompt: PromptArtifact = SceneBeatJudgePrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate('sceneBeatJudge', toPromptMessages(prompt), {
      ...options,
      temperature: options.temperature ?? SceneBeatJudgePrompt.config.temperature,
      maxTokens: options.maxTokens ?? SceneBeatJudgePrompt.config.maxTokens,
    });

    return coerceBeatVerdict(parseBeatJsonObject(response.text));
  }

  public async attributeSceneDialogue(
    input: SceneDialogueAttributionInput,
    options: GenerateTextOptions = {},
  ): Promise<DialogueAttribution[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneDialogueAttribution', options);
    const prompt: PromptArtifact = SceneDialogueAttributionPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate(
      'sceneDialogueAttribution',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? SceneDialogueAttributionPrompt.config.temperature,
        maxTokens: options.maxTokens ?? SceneDialogueAttributionPrompt.config.maxTokens,
      },
    );

    return coerceDialogueAttribution(
      response.text,
      input.lines.length,
      input.candidates.map((candidate) => candidate.id),
    );
  }

  public async proofreadSceneText(
    input: SceneProofreadInput,
    options: GenerateTextOptions = {},
  ): Promise<ProofreadEdit[]> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneProofread', options);
    const prompt: PromptArtifact = SceneProofreadPrompt.build(input, variant);
    const response: AiGenerateResponse = await this.gateway.generate(
      'sceneProofread',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? SceneProofreadPrompt.config.temperature,
        maxTokens: options.maxTokens ?? SceneProofreadPrompt.config.maxTokens,
      },
    );

    return coerceProofreadEdits(response.text);
  }

  public async expandSceneSection(
    input: SceneSectionExpansionInput,
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneSectionExpansion', options);
    const prompt: PromptArtifact = SceneSectionExpansionPrompt.build(
      { ...input, style: options.styleDirective },
      variant,
    );
    const response: AiGenerateResponse = await this.gateway.generate(
      'sceneSectionExpansion',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? SceneSectionExpansionPrompt.config.temperature,
        maxTokens: options.maxTokens ?? SceneSectionExpansionPrompt.config.maxTokens,
      },
    );

    return response.text.trim();
  }

  public async fixSceneSectionParagraphs(
    input: SceneSectionParagraphFixInput,
    options: GenerateTextOptions = {},
  ): Promise<ParagraphRewrite[] | undefined> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneSectionExpansion', options);
    const prompt: PromptArtifact = SceneSectionParagraphFixPrompt.build(
      { ...input, style: options.styleDirective },
      variant,
    );
    const response: AiGenerateResponse = await this.gateway.generate(
      'sceneSectionExpansion',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? SceneSectionParagraphFixPrompt.config.temperature,
        maxTokens: options.maxTokens ?? SceneSectionParagraphFixPrompt.config.maxTokens,
      },
    );

    return response.isTruncated === true
      ? undefined
      : coerceParagraphRewrites(response.text, input.paragraphCount);
  }

  public async fillSceneSection(
    input: SceneSectionFillInput,
    options: GenerateTextOptions = {},
  ): Promise<ParagraphRewrite[] | undefined> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneSectionExpansion', options);
    const prompt: PromptArtifact = SceneSectionFillPrompt.build(
      { ...input, style: options.styleDirective },
      variant,
    );
    const response: AiGenerateResponse = await this.gateway.generate(
      'sceneSectionExpansion',
      toPromptMessages(prompt),
      {
        ...options,
        temperature: options.temperature ?? SceneSectionFillPrompt.config.temperature,
        maxTokens: options.maxTokens ?? SceneSectionFillPrompt.config.maxTokens,
        reasoningEffort: options.reasoningEffort ?? SceneSectionFillPrompt.config.reasoningEffort,
      },
    );

    return response.isTruncated === true
      ? undefined
      : coerceParagraphRewrites(response.text, input.paragraphCount);
  }

  public async applyGenreFormat(
    dialogue: string,
    format: ProjectFormat,
    options: GenerateTextOptions = {},
  ): Promise<string> {
    const variant: PromptVariantId = this.gateway.resolvePromptVariant('sceneDraft', options);
    const prompt: PromptArtifact = GenreFormattingPrompt.build(dialogue, format, variant, options.styleDirective);
    const response: AiGenerateResponse = await this.gateway.generate('sceneDraft', toPromptMessages(prompt), options);

    return response.text.trim();
  }
}

