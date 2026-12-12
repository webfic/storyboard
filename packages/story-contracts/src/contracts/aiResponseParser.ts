export function parseJsonArray(response: string): unknown[] | null {
  const match: RegExpMatchArray | null = response.match(/\[[\s\S]*\]/);

  if (!match) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(match[0]);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function parseJsonObject(response: string): Record<string, unknown> | null {
  const match: RegExpMatchArray | null = response.match(/\{[\s\S]*\}/);
  const greedy: Record<string, unknown> | null = match ? toPlainObject(match[0]) : null;

  return greedy ?? scanBalancedObject(response);
}

function scanBalancedObject(response: string): Record<string, unknown> | null {
  for (
    let start: number = response.indexOf('{');
    start !== -1;
    start = response.indexOf('{', start + 1)
  ) {
    const end: number = findBalancedEnd(response, start);

    if (end === -1) {
      continue;
    }

    const parsed: Record<string, unknown> | null = toPlainObject(response.slice(start, end + 1));

    if (parsed) {
      return parsed;
    }
  }

  return null;
}

function findBalancedEnd(text: string, start: number): number {
  let depth: number = 0;
  let isInString: boolean = false;
  let isEscaped: boolean = false;

  for (let index: number = start; index < text.length; index += 1) {
    const character: string | undefined = text[index];

    if (isEscaped) {
      isEscaped = false;
      continue;
    }

    if (character === '\\' && isInString) {
      isEscaped = true;
      continue;
    }

    if (character === '"') {
      isInString = !isInString;
      continue;
    }

    if (isInString) {
      continue;
    }

    if (character === '{') {
      depth += 1;
    } else if (character === '}') {
      depth -= 1;

      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

function toPlainObject(candidate: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(candidate);

    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function parseBulletList(response: string): string[] {
  return response
    .split('\n')
    .filter((line) => line.trim().startsWith('-'))
    .map((line) => line.trim().replace(/^-\s*/, ''))
    .filter((item) => item.length > 0);
}
