import type React from 'react';

import { Button } from '#ui/components/ui/Button';

export interface FailureNoticeProps {
  readonly message: string;
  readonly reason?: string;
  readonly onRetry: () => void;
}

export function FailureNotice({ message, reason, onRetry }: FailureNoticeProps): React.ReactElement {
  return (
    <div
      role="alert"
      className="flex h-fit flex-wrap items-center justify-between gap-2 rounded-md border border-sb-fg-error px-2.5 py-1.5 text-xs text-sb-fg-error"
    >
      <span className="min-w-0">
        {message}
        {reason === undefined ? null : <span className="block text-sb-fg-muted">{reason}</span>}
      </span>
      <Button variant="secondary" onClick={onRetry}>
        다시 하기
      </Button>
    </div>
  );
}
