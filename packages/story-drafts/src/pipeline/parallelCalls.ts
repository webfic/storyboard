export async function runCallsTogether<Item, Answer>(
  items: readonly Item[],
  callsTogether: number,
  call: (item: Item, index: number) => Promise<Answer>,
): Promise<Answer[]> {
  const answers: Answer[] = new Array<Answer>(items.length);
  const failures: unknown[] = [];
  const waiting: IterableIterator<[number, Item]> = items.entries();

  const callUntilNoneWaits = async (): Promise<void> => {
    for (const [index, item] of waiting) {
      try {
        answers[index] = await call(item, index);
      } catch (error) {
        failures.push(error);
      }
      if (failures.length > 0) {
        return;
      }
    }
  };
  const callerCount: number = Math.min(callsTogether, items.length);
  await Promise.all(Array.from({ length: callerCount }, callUntilNoneWaits));

  if (failures.length > 0) {
    throw failures[0];
  }

  return answers;
}

export async function runCallsTogetherAfterFirst<Item, Answer>(
  items: readonly Item[],
  callsTogether: number,
  call: (item: Item, index: number) => Promise<Answer>,
): Promise<Answer[]> {
  const firstAnswers: Answer[] = await runCallsTogether(items.slice(0, 1), callsTogether, call);
  const laterAnswers: Answer[] = await runCallsTogether(
    items.slice(1),
    callsTogether,
    (item, index) => call(item, index + 1),
  );

  return [...firstAnswers, ...laterAnswers];
}
