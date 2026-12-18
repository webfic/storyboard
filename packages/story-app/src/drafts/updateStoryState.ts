import { chronologyCheckLines, chronologyPromptLines } from '@storyboard/story-chronology';
import {
  confirmationEntry,
  mergeStoryState,
  readConfirmationOrigin,
  recordStoryStateScene,
  formatStoryStateForPrompt,
  sceneBeatText,
  splitConfirmationItems,
  withOpenCount,
  type ConfirmationSplit,
  type DraftConfirmationItem,
  type ReceivedConfirmation,
  type StoryStateEntry,
  type StoryState,
} from '@storyboard/story-format';
import type { StoryboardAiService } from '@storyboard/story-ai';
import type { StoryStateUpdateItem } from '@storyboard/story-contracts';
import type { AiGateway } from '@storyboard/story-ai';
import type { StoryLedger } from '@storyboard/story-memory';
import type { SceneGenerationInputs } from '#app/drafts/sceneGenerationInputs';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { DraftConfirmations } from '#app/drafts/draftConfirmations';

type StoryStateRequest = Parameters<StoryboardAiService['updateStoryState']>[0];
type StoryStateConfirm = NonNullable<StoryStateRequest['confirm']>;

const maxCardFacts: number = 40;

function confirmInputOf(inputs: SceneGenerationInputs, previous: StoryState): StoryStateConfirm {
  return {
    beats: (inputs.context.scene.card?.beats ?? []).map(sceneBeatText),
    cardFacts: inputs.canonFactLines.slice(0, maxCardFacts),
    chronology: chronologyPromptLines(inputs.chronology),
    secrets: chronologyCheckLines(inputs.chronology),
    taken: previous.entries.filter((entry) => entry.throughScene === inputs.scene.order).map((entry) => entry.text),
  };
}

function confirmationItemsOf(items: readonly StoryStateUpdateItem[], mapping: StoryStateEntryMapping): DraftConfirmationItem[] {
  return items.map((item, index): DraftConfirmationItem => {
    const witnesses: readonly string[] = mapping.entries[index]?.witnesses ?? [];
    return {
      id: `c${index + 1}`,
      section: item.section,
      text: item.text,
      ...(witnesses.length === 0 ? {} : { witnesses }),
      ...(item.when === undefined ? {} : { when: item.when }),
      ...(item.at === undefined ? {} : { at: item.at }),
      origin: readConfirmationOrigin(item.origin),
    };
  });
}

export interface StoryStateEntryMapping {
  readonly entries: StoryStateEntry[];
  readonly unknownWitnesses: readonly string[];
}

export function toStoryStateEntries(
  items: readonly StoryStateUpdateItem[],
  characters: readonly {
    readonly id: string;
    readonly name: string;
    readonly aliases?: readonly string[];
  }[],
): StoryStateEntryMapping {
  const everyone: string[] = characters.map((character) => character.id);
  const idByName: Map<string, string> = witnessIdsByName(characters);

  const unknownWitnesses: Set<string> = new Set<string>();
  const entries: StoryStateUpdateItem[] = items.map((item): StoryStateUpdateItem => {
    const names: readonly string[] = item.witnesses ?? [];
    const unknown: string[] = names.filter((name) => !idByName.has(name));
    unknown.forEach((name) => unknownWitnesses.add(name));

    const witnesses: string[] =
      names.length === 0 || unknown.length > 0
        ? everyone
        : [...new Set(names.map((name) => idByName.get(name) as string))];

    return {
      section: item.section,
      text: item.text,
      ...(witnesses.length > 0 ? { witnesses } : {}),
    };
  });

  return { entries, unknownWitnesses: [...unknownWitnesses] };
}

function witnessIdsByName(
  characters: readonly {
    readonly id: string;
    readonly name: string;
    readonly aliases?: readonly string[];
  }[],
): Map<string, string> {
  const idByName: Map<string, string> = new Map<string, string>();
  for (const character of characters) {
    idByName.set(character.name, character.id);
    for (const alias of character.aliases ?? []) {
      idByName.set(alias, character.id);
    }
  }

  const idsByToken: Map<string, Set<string>> = new Map<string, Set<string>>();
  for (const character of characters) {
    for (const token of character.name.split(/\s+/).filter((part) => part.length > 0)) {
      idsByToken.set(token, new Set([...(idsByToken.get(token) ?? []), character.id]));
    }
  }
  for (const [token, ids] of idsByToken) {
    if (!idByName.has(token) && ids.size === 1) {
      idByName.set(token, [...ids][0] as string);
    }
  }

  return idByName;
}

export function witnessNameLabels(
  characters: readonly { readonly name: string; readonly aliases?: readonly string[] }[],
): string[] {
  return characters.map((character) =>
    character.aliases && character.aliases.length > 0
      ? `${character.name} (별칭: ${character.aliases.join(', ')})`
      : character.name,
  );
}

export interface StoryStateRecorderDependencies {
  readonly logger: IStoryboardLogger;
  readonly storyLedger: StoryLedger;
  readonly aiGateway: AiGateway;
  readonly confirmations?: DraftConfirmations;
}

export class StoryStateRecorder {
  public constructor(private readonly dependencies: StoryStateRecorderDependencies) {}

  public async updateAfterGeneration(
    inputs: SceneGenerationInputs,
    aiService: StoryboardAiService,
    draftBody: string,
    skeletonFacts: readonly string[] = [],
    hasUnconfirmed: boolean = false,
  ): Promise<void> {
    try {
      await this.recordFromDraft(inputs, aiService, draftBody, skeletonFacts, hasUnconfirmed);
    } catch (error) {
      this.dependencies.logger.warn(`이야기 상태를 갱신하지 못했습니다: ${String(error)}`);
    }
  }

  public async recordFromDraft(
    inputs: SceneGenerationInputs,
    aiService: StoryboardAiService,
    draftBody: string,
    skeletonFacts: readonly string[] = [],
    hasUnconfirmed: boolean = false,
  ): Promise<void> {
    const { logger, storyLedger, aiGateway } = this.dependencies;
    const { threadPaths, scene, context, inputHash } = inputs;

    const previous: StoryState = await storyLedger.read(
      threadPaths.workspaceRoot,
      threadPaths.threadId,
    );
    const isConfirming: boolean = (await this.dependencies.confirmations?.isConfirming(threadPaths.workspaceRoot)) ?? false;
    const items: StoryStateUpdateItem[] = await aiService.updateStoryState(
      {
        sceneTitle: scene.stem,
        draftBody,
        previousState: formatStoryStateForPrompt(previous, scene.order, draftBody),
        characterNames: witnessNameLabels(context.characters),
        ...(skeletonFacts.length === 0 ? {} : { skeletonFacts }),
        ...(isConfirming ? { confirm: confirmInputOf(inputs, previous) } : {}),
      },
      {
        providerId: aiGateway.getTaskProvider('storyStateUpdate'),
        attribution: { primary: { kind: 'scene', id: scene.stem } },
      },
    );

    const mapping: StoryStateEntryMapping = toStoryStateEntries(items, context.characters);
    if (mapping.unknownWitnesses.length > 0) {
      logger.warn(
        `${scene.stem}: 이야기 상태의 목격자 이름 ${mapping.unknownWitnesses.join(', ')}이(가) 등장인물 카드와 맞지 않아 그 항목은 씬의 모든 인물이 아는 것으로 기록했습니다. 가명·호칭이면 그 카드의 aliases 에 적어 주세요`,
      );
    }

    if (isConfirming) {
      await this.recordForConfirmation(inputs, previous, confirmationItemsOf(items, mapping), hasUnconfirmed);
      return;
    }

    const merged: StoryState =
      items.length === 0
        ? recordStoryStateScene(previous, scene.order, inputHash)
        : mergeStoryState(previous, mapping.entries, scene.order, inputHash);

    await storyLedger.write(threadPaths.workspaceRoot, threadPaths.threadId, merged);
  }

  private async recordForConfirmation(
    inputs: SceneGenerationInputs,
    previous: StoryState,
    items: readonly DraftConfirmationItem[],
    hasUnconfirmed: boolean,
  ): Promise<void> {
    const { storyLedger, confirmations } = this.dependencies;
    const { threadPaths, scene, inputHash } = inputs;
    const received: readonly ReceivedConfirmation[] =
      hasUnconfirmed && confirmations !== undefined
        ? await confirmations.unconfirmedSources(threadPaths.workspaceRoot, scene.order, threadPaths.threadId)
        : [];
    const split: ConfirmationSplit = splitConfirmationItems(items);
    const passed: readonly StoryStateEntry[] = split.passed.map((item) => confirmationEntry(item, scene.order));
    const merged: StoryState =
      passed.length === 0
        ? recordStoryStateScene(previous, scene.order, inputHash)
        : mergeStoryState(previous, passed, scene.order, inputHash);

    await storyLedger.write(threadPaths.workspaceRoot, threadPaths.threadId, withOpenCount(merged, scene.order, split.questions.length));
    await confirmations?.writeBook(threadPaths.workspaceRoot, {
      scene: scene.sceneId ?? scene.stem,
      open: split.questions,
      passed: split.passed,
      dropped: [],
      isReviewed: split.passed.length === 0,
      ...(received.length === 0 ? {} : { received }),
    });
  }
}
