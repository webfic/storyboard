import type { CommandOutcome } from '@/commands/outcome';

export interface CommandFailure extends CommandOutcome {
  readonly ok: false;
}

export interface CommandSuccess extends CommandOutcome {
  readonly ok: true;
}

export function failure(message: string, data?: unknown): CommandFailure {
  return data === undefined ? { ok: false, message } : { ok: false, message, data };
}

export function success(message: string, data?: unknown): CommandSuccess {
  return data === undefined ? { ok: true, message } : { ok: true, message, data };
}
