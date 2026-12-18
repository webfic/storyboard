import {
  compositionCatalog,
  compositionKinds,
  pointOfViewCatalog,
  pointOfViews,
  type CompositionKind,
  type PointOfView,
} from '@storyboard/story-format';
import type { StoryboardRequestPayload } from '@storyboard/story-rpc';
import React, { useState } from 'react';

import { Button } from '#ui/components/ui/Button';
import { sbInputClass } from '#ui/components/ui/formClasses';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useScreenTransport } from '#ui/lib/screenTransport';

export interface NewWorkWizardProps {
  readonly folderName: string;
}

type WizardStep = 0 | 1 | 2;
type LengthChoice = 'unset' | 'short' | 'medium' | 'long';
type CreatePhase = 'editing' | 'creating' | 'created';

interface WorkDraft {
  readonly name: string;
  readonly genre: string;
  readonly audience: string;
  readonly pov: PointOfView | '';
  readonly composition: CompositionKind | '';
  readonly length: LengthChoice;
  readonly concept: string;
}

interface LengthOption {
  readonly choice: LengthChoice;
  readonly label: string;
  readonly characterCount?: number;
}

const stepTitles: readonly string[] = ['제목 · 장르 · 독자', '시점 · 구성 · 분량', '컨셉'];

const lengthOptions: readonly LengthOption[] = [
  { choice: 'unset', label: '정하지 않음' },
  { choice: 'short', label: '단편 (약 3만 자)', characterCount: 30000 },
  { choice: 'medium', label: '중편 (약 10만 자)', characterCount: 100000 },
  { choice: 'long', label: '장편 (약 30만 자)', characterCount: 300000 },
];

const lastStep: WizardStep = 2;
const fieldClass: string = 'flex flex-col gap-1 text-sm text-sb-fg';

export function NewWorkWizard({ folderName }: NewWorkWizardProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [step, setStep] = useState<WizardStep>(0);
  const [draft, setDraft] = useState<WorkDraft>({
    name: folderName,
    genre: '',
    audience: '',
    pov: '',
    composition: '',
    length: 'unset',
    concept: '',
  });
  const [phase, setPhase] = useState<CreatePhase>('editing');
  const [failure, setFailure] = useState<string | undefined>(undefined);

  const change = (patch: Partial<WorkDraft>): void => setDraft((current: WorkDraft) => ({ ...current, ...patch }));
  const hasName: boolean = draft.name.trim().length > 0;

  const create = async (): Promise<void> => {
    setPhase('creating');
    setFailure(undefined);
    try {
      await callRpc(transport, 'workspace.create', { ...requestOf(draft) });
      setPhase('created');
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : String(error));
      setPhase('editing');
    }
  };

  if (phase === 'created') {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-3 p-8">
        <h1 className="font-display m-0 text-2xl text-sb-fg">«{draft.name.trim()}»을 만들었습니다</h1>
        <p role="status" className="m-0 text-sm text-sb-fg-muted">
          작품을 여는 중입니다…
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 p-8">
      <header className="flex flex-col gap-1">
        <p className="m-0 text-xs text-sb-fg-muted">
          새 작품 · {step + 1}/{stepTitles.length} {stepTitles[step]}
        </p>
        <h1 className="font-display m-0 text-2xl text-sb-fg">이 폴더에 새 작품을 만듭니다</h1>
        <p className="m-0 text-sm text-sb-fg-muted">
          제목만 있으면 만들 수 있습니다. 나머지는 나중에 «설정 › 작품 계약»에서 바꿀 수 있습니다.
        </p>
      </header>

      <ol aria-label="단계" className="m-0 flex list-none gap-1.5 p-0">
        {stepTitles.map((title: string, index: number) => (
          <li
            key={title}
            aria-current={index === step ? 'step' : undefined}
            className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-sb-accent-background' : 'bg-sb-border'}`}
          />
        ))}
      </ol>

      {step === 0 ? (
        <div className="flex flex-col gap-3">
          <label className={fieldClass}>
            제목
            <input className={sbInputClass} value={draft.name} onChange={(event) => change({ name: event.target.value })} />
          </label>
          <label className={fieldClass}>
            장르
            <input
              className={sbInputClass}
              value={draft.genre}
              placeholder="예: 미스터리, 판타지, 로맨스"
              onChange={(event) => change({ genre: event.target.value })}
            />
          </label>
          <label className={fieldClass}>
            독자층
            <input
              className={sbInputClass}
              value={draft.audience}
              placeholder="예: 성인 독자, 청소년"
              onChange={(event) => change({ audience: event.target.value })}
            />
          </label>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="flex flex-col gap-3">
          <label className={fieldClass}>
            시점
            <select
              className={sbInputClass}
              value={draft.pov}
              onChange={(event) => change({ pov: pointOfViewOf(event.target.value) })}
            >
              <option value="">정하지 않음</option>
              {pointOfViews.map((pov: PointOfView) => (
                <option key={pov} value={pov}>
                  {pointOfViewCatalog[pov].optionLabel}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClass}>
            구성
            <select
              className={sbInputClass}
              value={draft.composition}
              onChange={(event) => change({ composition: compositionOf(event.target.value) })}
            >
              <option value="">정하지 않음</option>
              {compositionKinds.map((composition: CompositionKind) => (
                <option key={composition} value={composition}>
                  {compositionCatalog[composition].optionLabel}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1 p-0 text-sm text-sb-fg">목표 분량</legend>
            {lengthOptions.map((option: LengthOption) => (
              <label key={option.choice} className="flex items-center gap-2 text-sm text-sb-fg">
                <input
                  type="radio"
                  name="length"
                  checked={draft.length === option.choice}
                  onChange={() => change({ length: option.choice })}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
        </div>
      ) : null}

      {step === lastStep ? (
        <div className="flex flex-col gap-3">
          <label className={fieldClass}>
            컨셉
            <textarea
              className={`${sbInputClass} min-h-32`}
              value={draft.concept}
              placeholder="한두 문장으로: 누가, 무엇을 원하고, 무엇이 막는지"
              onChange={(event) => change({ concept: event.target.value })}
            />
          </label>
          <dl className="m-0 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <SummaryRow term="제목" value={draft.name.trim()} />
            <SummaryRow term="장르" value={draft.genre.trim()} />
            <SummaryRow term="독자층" value={draft.audience.trim()} />
            <SummaryRow term="시점" value={draft.pov === '' ? '' : pointOfViewCatalog[draft.pov].label} />
            <SummaryRow term="구성" value={draft.composition === '' ? '' : compositionCatalog[draft.composition].label} />
            <SummaryRow
              term="목표 분량"
              value={lengthOptions.find((option: LengthOption) => option.choice === draft.length && option.characterCount !== undefined)?.label ?? ''}
            />
          </dl>
        </div>
      ) : null}

      {failure === undefined ? null : (
        <p role="alert" className="m-0 rounded-md border border-sb-fg-error px-2.5 py-1.5 text-xs text-sb-fg-error">
          {failure}
        </p>
      )}

      <footer className="flex justify-between gap-2">
        <Button variant="secondary" disabled={step === 0} onClick={() => setStep(previousStep(step))}>
          이전
        </Button>
        {step === lastStep ? (
          <Button disabled={!hasName || phase === 'creating'} onClick={() => void create()}>
            {phase === 'creating' ? '만드는 중…' : '작품 만들기'}
          </Button>
        ) : (
          <Button disabled={!hasName} onClick={() => setStep(nextStep(step))}>
            다음
          </Button>
        )}
      </footer>
    </main>
  );
}

function SummaryRow({ term, value }: { readonly term: string; readonly value: string }): React.ReactElement {
  return (
    <>
      <dt className="text-sb-fg-muted">{term}</dt>
      <dd className="m-0 text-sb-fg">{value.length === 0 ? '정하지 않음' : value}</dd>
    </>
  );
}

function nextStep(step: WizardStep): WizardStep {
  return step === 0 ? 1 : lastStep;
}

function previousStep(step: WizardStep): WizardStep {
  return step === lastStep ? 1 : 0;
}

function pointOfViewOf(value: string): PointOfView | '' {
  return pointOfViews.find((pov: PointOfView): boolean => pov === value) ?? '';
}

function compositionOf(value: string): CompositionKind | '' {
  return compositionKinds.find((composition: CompositionKind): boolean => composition === value) ?? '';
}

function requestOf(draft: WorkDraft): StoryboardRequestPayload<'workspace.create'> {
  const characterCount: number | undefined = lengthOptions.find(
    (option: LengthOption): boolean => option.choice === draft.length,
  )?.characterCount;
  const genre: string = draft.genre.trim();
  const audience: string = draft.audience.trim();
  const concept: string = draft.concept.trim();
  return {
    name: draft.name.trim(),
    ...(genre.length === 0 ? {} : { genre }),
    ...(audience.length === 0 ? {} : { audience }),
    ...(draft.pov === '' ? {} : { pov: draft.pov }),
    ...(draft.composition === '' ? {} : { composition: draft.composition }),
    ...(characterCount === undefined ? {} : { targetWordCount: characterCount }),
    ...(concept.length === 0 ? {} : { concept }),
  };
}
