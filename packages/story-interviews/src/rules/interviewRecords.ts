import type {
  InterviewAnswer,
  InterviewAxis,
  InterviewRecord,
  InterviewWorkingModel,
} from '@storyboard/story-format';

export function closeSessionRecords(model: InterviewWorkingModel, sessionId: string): InterviewWorkingModel {
  return {
    ...model,
    records: model.records.flatMap((record): InterviewRecord[] => {
      if (record.sessionId !== sessionId) {
        return [record];
      }

      return record.answer === undefined ? [] : [{ ...record, isConfirmed: true }];
    }),
  };
}

export function isRelationRecord(record: InterviewRecord): boolean {
  return record.source.kind === 'relation';
}

export function describeRecordAnswer(record: InterviewRecord, axes: readonly InterviewAxis[]): string | undefined {
  const axis: InterviewAxis | undefined = axes.find((candidate) => candidate.id === record.axisId);
  const answer: InterviewAnswer | undefined = record.answer;

  if (answer === undefined || answer.kind === 'skipped' || axis === undefined) {
    return undefined;
  }

  const valueId: string =
    answer.kind === 'chosen' ? (record.options[answer.index]?.valueId ?? '') : answer.valueId;
  const label: string = axis.values.find((value) => value.id === valueId)?.label ?? valueId;
  const text: string =
    answer.kind === 'chosen' ? (record.options[answer.index]?.text ?? '') : answer.text;

  return `${record.situation} → ${axis.label}: ${label} — ${text}`;
}
