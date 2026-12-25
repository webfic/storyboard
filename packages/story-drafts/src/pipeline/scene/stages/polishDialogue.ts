import {
  claimableRewriteText,
  mergeDialogueRewrites,
  numberSkeletonDialogue,
  type DialogueRewriteMerge,
  type NumberedSkeleton,
} from '#drafts/pipeline/dialogueRewrites';
import { runCallsTogetherAfterFirst } from '#drafts/pipeline/parallelCalls';
import { characterSpeechToOthers } from '#drafts/pipeline/scene/characterVoices';
import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import {
  assertNotCancelled,
  buildGenerateOptions,
  withAttribution,
} from '#drafts/pipeline/sceneGenerationStages';
import type { DialoguePolishSummary } from '#drafts/pipeline/sceneGenerationTypes';
import {
  findPolishedLineViolations,
  validatePolishedSkeleton,
  violationKindsOf,
  type SectionViolation,
} from '#drafts/pipeline/sectionValidation';
import {
  characterCatchphrases,
  type GenerateTextOptions,
  type SceneDialoguePolishResult,
  type SceneDialogueRewrite,
} from '@storyboard/story-ai';
import {
  findBeatCoinedAddressTerms,
  type SceneWarning,
} from '@storyboard/story-model';
import type {
  SceneStageId,
  TraceDialogueLineChange,
} from '@storyboard/story-contracts';
import type { CharacterCard } from '@storyboard/story-format';

const firstAttemptNumber: number = 1;

export interface DialoguePolishOutcome {
  readonly text: string;
  readonly warnings: readonly SceneWarning[];
  readonly summary: DialoguePolishSummary | undefined;
}

export interface PartialRewrites {
  rewrites: readonly SceneDialogueRewrite[];
  heldBack: number;
  heldBackLines: readonly number[];
}

export function otherVoices(
  characters: readonly CharacterCard[],
  name: string,
): Readonly<Record<string, string>> {
  return Object.fromEntries(
    characters.flatMap((character) => {
      const voice: string | undefined = character.voice?.[0]?.trim();
      return character.name === name || voice === undefined || voice.length === 0
        ? []
        : [[character.name, voice]];
    }),
  );
}

function keepRetriedLinesOnly(
  response: SceneDialoguePolishResult,
  earlier: PartialRewrites | undefined,
): SceneDialoguePolishResult {
  if (earlier === undefined) {
    return response;
  }

  const retriedLines: Set<number> = new Set(earlier.heldBackLines);
  return {
    ...response,
    rewrites: response.rewrites.filter((rewrite) => retriedLines.has(rewrite.index)),
  };
}

interface DialoguePolishContext {
  readonly run: SceneGenerationRun;
  readonly options: GenerateTextOptions;
  readonly numbered: NumberedSkeleton;
  readonly speakers: readonly string[];
  readonly catchphrases: ReadonlyMap<string, readonly string[]>;
  readonly coinedAddressTerms: readonly string[];
  readonly speechToOthers: ReadonlyMap<string, readonly string[]>;
}

interface SpeakerPolishAnswer {
  readonly name: string;
  readonly response: SceneDialoguePolishResult;
}

interface RewriteJudgement {
  readonly kept: readonly SceneDialogueRewrite[];
  readonly lineViolations: ReadonlyMap<number, readonly SectionViolation[]>;
  readonly sceneViolations: readonly SectionViolation[];
}

class DialoguePolishTally {
  private readonly accepted: Map<string, readonly SceneDialogueRewrite[]> = new Map<
    string,
    readonly SceneDialogueRewrite[]
  >();
  private readonly rejected: Map<string, readonly SectionViolation[]> = new Map<
    string,
    readonly SectionViolation[]
  >();
  private readonly partial: Map<string, PartialRewrites> = new Map<string, PartialRewrites>();
  private readonly truncated: Set<string> = new Set<string>();

  public getRetryReasons(name: string): string[] | undefined {
    return this.rejected.get(name)?.map((violation) => violation.detail);
  }

  public getPartial(name: string): PartialRewrites | undefined {
    return this.partial.get(name);
  }

  public recordTruncation(name: string, isTruncated: boolean): void {
    if (isTruncated) {
      this.truncated.add(name);
    } else {
      this.truncated.delete(name);
    }
  }

  public recordAccepted(name: string, rewrites: readonly SceneDialogueRewrite[]): void {
    this.accepted.set(name, rewrites);
    this.rejected.delete(name);
    this.partial.delete(name);
  }

  public recordRejected(
    name: string,
    violations: readonly SectionViolation[],
    partialRewrites: PartialRewrites | undefined,
  ): void {
    this.rejected.set(name, violations);
    if (partialRewrites === undefined) {
      this.partial.delete(name);
    } else {
      this.partial.set(name, partialRewrites);
    }
  }

  public acceptPartialRewrites(): void {
    for (const [name, kept] of this.partial) {
      this.accepted.set(name, kept.rewrites);
    }
  }

  public getAccepted(): ReadonlyMap<string, readonly SceneDialogueRewrite[]> {
    return this.accepted;
  }

  public describeWarnings(): SceneWarning[] {
    return [
      ...[...this.rejected.entries()].map(([name, violations]): SceneWarning => {
        const details: string = violations.map((violation) => violation.detail).join(' / ');
        const kept: PartialRewrites | undefined = this.partial.get(name);
        const message: string =
          kept === undefined
            ? `${name}의 대사 다듬기를 되돌렸습니다 — ${details}`
            : `${name}의 대사 ${kept.heldBack}개를 뼈대대로 두었습니다 — ${details}`;
        return { message, kinds: violationKindsOf(violations) };
      }),
      ...[...this.truncated]
        .filter((name) => !this.rejected.has(name))
        .map((name): SceneWarning => ({
          message: `${name}의 대사 다듬기 응답이 출력 한도에서 잘려 일부 대사를 손보지 못했습니다`,
        })),
    ];
  }
}

export class PolishDialogueStage implements ISceneStage {
  public readonly id: SceneStageId = 'polishDialogue';

  public async run(run: SceneGenerationRun, stageWarnings: SceneWarning[]): Promise<void> {
    const polished: DialoguePolishOutcome = await this.polishDialogueOrKeepSkeleton(
      run,
      withAttribution(
        {
          ...buildGenerateOptions(run.providers, 'sceneDialoguePolish'),
          styleDirective: run.styleDirective,
        },
        { primary: run.sceneRef },
      ),
    );

    run.polishedText = polished.text;
    run.dialoguePolish = polished.summary;
    stageWarnings.push(...polished.warnings);
    assertNotCancelled(run.shouldCancel);
  }

  private async polishDialogueOrKeepSkeleton(
    run: SceneGenerationRun,
    options: GenerateTextOptions,
  ): Promise<DialoguePolishOutcome> {
    const numbered: NumberedSkeleton = numberSkeletonDialogue(run.skeleton, run.tuning);
    const speakers: string[] = [...run.personasUsed.keys()];

    if (numbered.dialogues.length === 0 || speakers.length === 0) {
      run.onProgress?.('polishDialogue', 1, 1);
      return { text: run.skeleton, warnings: [], summary: undefined };
    }

    const context: DialoguePolishContext = {
      run,
      options,
      numbered,
      speakers,
      catchphrases: characterCatchphrases(run.context.characters),
      coinedAddressTerms: findBeatCoinedAddressTerms(
        run.context.scene.card?.beats ?? [],
        run.context.characters,
      ),
      speechToOthers: characterSpeechToOthers(run.context.characters),
    };
    const tally: DialoguePolishTally = new DialoguePolishTally();

    await this.polishInRounds(context, tally);
    tally.acceptPartialRewrites();

    return this.buildOutcome(context, tally);
  }

  private async polishInRounds(
    context: DialoguePolishContext,
    tally: DialoguePolishTally,
  ): Promise<void> {
    let pending: readonly string[] = context.speakers;

    for (
      let attempt: number = 0;
      attempt < context.run.tuning.polishRetryLimit && pending.length > 0;
      attempt += 1
    ) {
      pending = await this.polishRound(context, tally, pending);
    }
  }

  private async polishRound(
    context: DialoguePolishContext,
    tally: DialoguePolishTally,
    pending: readonly string[],
  ): Promise<string[]> {
    const answers: SpeakerPolishAnswer[] = await runCallsTogetherAfterFirst(
      pending,
      context.run.callLimits.stage,
      async (name, position): Promise<SpeakerPolishAnswer> => {
        context.run.onProgress?.('polishDialogue', position + 1, pending.length);
        const response: SceneDialoguePolishResult = await this.requestPolish(
          context,
          name,
          tally.getRetryReasons(name),
          tally.getPartial(name)?.heldBackLines,
        );
        return { name, response };
      },
    );

    const failing: string[] = [];

    for (const answer of answers) {
      const isAccepted: boolean = this.judgePolish(context, tally, answer);
      if (!isAccepted) {
        failing.push(answer.name);
      }
    }

    return failing;
  }

  private judgePolish(
    context: DialoguePolishContext,
    tally: DialoguePolishTally,
    { name, response }: SpeakerPolishAnswer,
  ): boolean {
    const earlier: PartialRewrites | undefined = tally.getPartial(name);
    tally.recordTruncation(name, response.isTruncated);

    const scoped: SceneDialoguePolishResult = keepRetriedLinesOnly(response, earlier);
    const earlierRewrites: readonly SceneDialogueRewrite[] = earlier?.rewrites ?? [];
    const judgement: RewriteJudgement = this.judgeRewrites(context, name, scoped, earlierRewrites);
    const violations: SectionViolation[] = [
      ...[...judgement.lineViolations.values()].flat(),
      ...judgement.sceneViolations,
    ];
    context.run.report({
      kind: 'dialogue-polished',
      subject: name,
      attempt: tally.getRetryReasons(name) === undefined ? firstAttemptNumber : firstAttemptNumber + 1,
      reasons: violations.map((violation) => violation.detail),
      lines: this.describeLineChanges(context.numbered, scoped, judgement),
    });

    if (violations.length === 0) {
      tally.recordAccepted(name, [...earlierRewrites, ...scoped.rewrites]);
      return true;
    }

    tally.recordRejected(
      name,
      violations,
      judgement.sceneViolations.length === 0
        ? {
            rewrites: [...earlierRewrites, ...judgement.kept],
            heldBack: judgement.lineViolations.size,
            heldBackLines: [...judgement.lineViolations.keys()],
          }
        : undefined,
    );
    return false;
  }

  private describeLineChanges(
    numbered: NumberedSkeleton,
    response: SceneDialoguePolishResult,
    judgement: RewriteJudgement,
  ): TraceDialogueLineChange[] {
    return response.rewrites.flatMap((rewrite) => {
      const after: string | undefined = claimableRewriteText(rewrite, numbered);
      const before: string | undefined = numbered.dialogues[rewrite.index - 1]?.text;
      if (after === undefined || before === undefined) {
        return [];
      }

      const lineReasons: readonly string[] = (judgement.lineViolations.get(rewrite.index) ?? []).map(
        (violation) => violation.detail,
      );
      return [
        {
          number: rewrite.index,
          before,
          after,
          isKept: lineReasons.length === 0 && judgement.sceneViolations.length === 0,
          ...(lineReasons.length === 0 ? {} : { reasons: lineReasons }),
        },
      ];
    });
  }

  private requestPolish(
    context: DialoguePolishContext,
    name: string,
    retryReasons: string[] | undefined,
    retryLineNumbers: readonly number[] | undefined,
  ): Promise<SceneDialoguePolishResult> {
    const { run }: DialoguePolishContext = context;

    return run.aiService.polishSceneDialogue(
      {
        numberedSkeleton: context.numbered.text,
        character: {
          name,
          persona: run.personasUsed.get(name) ?? '',
          catchphrases: context.catchphrases.get(name) ?? [],
          samples: run.voiceSamples.get(name) ?? [],
          knowledge: run.input.characterKnowledge?.get(name) ?? [],
          speechToOthers: context.speechToOthers.get(name) ?? [],
          relationChanges: run.input.characterRelations?.get(name) ?? [],
        },
        otherCharacters: context.speakers.filter((other) => other !== name),
        otherVoices: otherVoices(run.context.characters, name),
        ...(retryReasons === undefined ? {} : { retryReasons }),
        ...(retryLineNumbers === undefined ? {} : { retryLineNumbers }),
      },
      {
        ...context.options,
        traceTag: {
          subject: name,
          attempt: retryReasons === undefined ? firstAttemptNumber : firstAttemptNumber + 1,
          ...(retryReasons === undefined ? {} : { retryReason: retryReasons.join(' / ') }),
        },
      },
    );
  }

  private judgeRewrites(
    context: DialoguePolishContext,
    name: string,
    response: SceneDialoguePolishResult,
    earlierRewrites: readonly SceneDialogueRewrite[],
  ): RewriteJudgement {
    const { run, numbered }: DialoguePolishContext = context;
    const lines: Map<number, string> = new Map(
      response.rewrites.flatMap((rewrite) => {
        const text: string | undefined = claimableRewriteText(rewrite, numbered);
        return text === undefined ? [] : [[rewrite.index, text] as const];
      }),
    );
    const lineViolations: Map<number, SectionViolation[]> = findPolishedLineViolations({
      skeleton: run.skeleton,
      lines,
      characters: run.context.characters,
      tuning: run.tuning,
      lineEnds: new Map(numbered.dialogues.map((dialogue, at) => [at + 1, dialogue.end] as const)),
      coinedAddressTerms: context.coinedAddressTerms,
    });
    const kept: SceneDialogueRewrite[] = response.rewrites.filter(
      (rewrite) => !lineViolations.has(rewrite.index),
    );
    const solo: DialogueRewriteMerge = mergeDialogueRewrites(
      run.skeleton,
      numbered,
      new Map([[name, [...earlierRewrites, ...kept]]]),
    );

    return { kept, lineViolations, sceneViolations: this.validateAgainstSkeleton(run, solo.text) };
  }

  private validateAgainstSkeleton(run: SceneGenerationRun, polished: string): SectionViolation[] {
    return validatePolishedSkeleton({
      skeleton: run.skeleton,
      polished,
      characters: run.context.characters,
      lengthLimit: run.skeleton.length * run.tuning.polishLengthLimitRatio,
      tuning: run.tuning,
    });
  }

  private buildOutcome(
    context: DialoguePolishContext,
    tally: DialoguePolishTally,
  ): DialoguePolishOutcome {
    const { run, numbered }: DialoguePolishContext = context;
    const warnings: SceneWarning[] = tally.describeWarnings();
    const merged: DialogueRewriteMerge = mergeDialogueRewrites(
      run.skeleton,
      numbered,
      tally.getAccepted(),
    );
    const combinedViolations: SectionViolation[] = this.validateAgainstSkeleton(run, merged.text);

    if (combinedViolations.length > 0) {
      return {
        text: run.skeleton,
        warnings: [
          ...warnings,
          ...combinedViolations.map((violation) => ({
            message: `대사 다듬기를 되돌렸습니다 — ${violation.detail}`,
            kinds: [violation.kind],
          })),
        ],
        summary: { lineCount: numbered.dialogues.length, polishedCount: 0, contestedCount: 0 },
      };
    }

    return this.buildPolishedOutcome(numbered, merged, warnings);
  }

  private buildPolishedOutcome(
    numbered: NumberedSkeleton,
    merged: DialogueRewriteMerge,
    warnings: readonly SceneWarning[],
  ): DialoguePolishOutcome {
    return {
      text: merged.text,
      warnings: [
        ...warnings,
        ...(merged.contestedIndices.length === 0
          ? []
          : [
              {
                message: `대사 ${merged.contestedIndices.join(', ')}번은 두 인물이 자기 대사라고 해 뼈대 그대로 두었습니다`,
              },
            ]),
      ],
      summary: {
        lineCount: numbered.dialogues.length,
        polishedCount: merged.replacedCount,
        contestedCount: merged.contestedIndices.length,
      },
    };
  }
}
