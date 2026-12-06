import type { InterviewAnswer, InterviewWorkingModel } from '@storyboard/story-model';

import type { InterviewContext } from '#engine/application/interviews/interviewContextLoader';

export function collectAnsweredRelationSpeech(model: InterviewWorkingModel): Map<string, string> {
  const latestByTarget: Map<string, string> = new Map<string, string>();

  for (const record of model.records) {
    const answer: InterviewAnswer | undefined = record.answer;
    if (record.source.kind !== 'relation' || answer === undefined || answer.kind === 'skipped') {
      continue;
    }
    const speech: string | undefined =
      answer.kind === 'written' ? answer.text : record.options[answer.index]?.text;
    if (speech !== undefined) {
      latestByTarget.set(record.source.target, speech);
    }
  }

  return latestByTarget;
}

export function collectRelationSpeechByTarget(context: InterviewContext): Map<string, string> {
  const speechByTarget: Map<string, string> = new Map<string, string>();
  if (context.card.type !== 'character') {
    return speechByTarget;
  }

  for (const relation of context.card.relations ?? []) {
    const speech: string = relation.speech?.trim() ?? '';
    if (speech.length > 0) {
      speechByTarget.set(relation.target, speech);
    }
  }
  for (const [target, speech] of collectAnsweredRelationSpeech(context.model)) {
    speechByTarget.set(target, speech);
  }

  return speechByTarget;
}

export function describeRelationSpeech(context: InterviewContext): string[] {
  return [...collectRelationSpeechByTarget(context)].map(
    ([target, speech]): string =>
      `${context.card.name} → ${context.relationTargetNames.get(target) ?? target}: ${speech}`,
  );
}
