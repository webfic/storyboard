import { MessageCircleQuestion } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { Button } from '@webview/components/ui/Button';
import { callRpc } from '@webview/lib/rpcClient';
import type { StudioQuestionScope, StudioQuestionView } from '@storyboard/story-contracts';
import type { VscodeApi } from '@webview/lib/vscodeApi';

interface QuestionCountResponse {
  readonly ok: boolean;
  readonly questions: readonly StudioQuestionView[];
}

export type QuestionBandProps = {
  readonly scope: StudioQuestionScope;
  readonly refreshKey: string;
  readonly vscodeApi?: VscodeApi;
  readonly onOpen: () => void;
};

function describeCount(questions: readonly StudioQuestionView[]): string {
  const confirmations: number = questions.filter(({ kind }) => kind === 'confirmation').length;
  const others: number = questions.length - confirmations;
  return [
    ...(confirmations === 0 ? [] : [`초고가 정한 것 ${confirmations}개`]),
    ...(others === 0
      ? []
      : [
          questions.some(({ kind }) => kind === 'chronology')
            ? `연대기 제안 ${others}개`
            : `씬의 때 ${others}개`,
        ]),
  ].join(' · ');
}

export function QuestionBand({
  scope,
  refreshKey,
  vscodeApi,
  onOpen,
}: QuestionBandProps): React.ReactElement | null {
  const [questions, setQuestions] = useState<readonly StudioQuestionView[]>([]);

  useEffect(() => {
    if (vscodeApi === undefined) {
      return;
    }

    void callRpc<QuestionCountResponse>(vscodeApi, 'questions.list', { scope })
      .then((response) => setQuestions(response.ok ? response.questions : []))
      .catch(() => setQuestions([]));
  }, [vscodeApi, refreshKey, scope.kind === 'project' ? 'project' : scope.stem]);

  if (questions.length === 0) {
    return null;
  }

  return (
    <section
      className="flex items-center justify-between gap-2 rounded-md border border-sb-border px-3 py-2"
      aria-label="답할 질문"
    >
      <p className="m-0 flex items-center gap-1.5 text-sm">
        <MessageCircleQuestion size={14} aria-hidden="true" />
        답할 질문 {questions.length}개 · {describeCount(questions)}
      </p>
      <Button onClick={onOpen}>질문 열기</Button>
    </section>
  );
}
