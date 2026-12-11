import type { InterviewDistillDraft } from '@storyboard/story-ai';
import type {
  CardCollectProposalDraft,
} from '@storyboard/story-contracts';
import type {
  BibleSubjectKind,
  StoryboardCard,
  StoryUri,
} from '@storyboard/story-format';

import { otherPlaceTokens, type BeatSituationOptions } from '#interviews/rules/interviewCoverage';
import { ReactionInterviewStrategy } from '#interviews/strategies/reactionInterviewStrategy';

export class BackgroundInterviewStrategy extends ReactionInterviewStrategy {
  protected readonly cardKind: BibleSubjectKind = 'background';

  protected override async situationOptionsFor(
    workspaceRoot: StoryUri,
    card: StoryboardCard,
  ): Promise<BeatSituationOptions> {
    return { otherPlaceTokens: otherPlaceTokens(card, await this.loadCards(workspaceRoot, 'background')) };
  }

  protected proposalDraftsFrom(distilled: InterviewDistillDraft): CardCollectProposalDraft[] {
    return [
      ...distilled.layout.map((value): CardCollectProposalDraft => ({ kind: 'layoutLine', value })),
      ...distilled.rules.map((value): CardCollectProposalDraft => ({ kind: 'ruleLine', value })),
      ...distilled.senses.map((value): CardCollectProposalDraft => ({ kind: 'sense', value })),
      ...distilled.description.map(
        (value): CardCollectProposalDraft => ({ kind: 'descriptionLine', value }),
      ),
    ];
  }
}
