import clsx from 'clsx';
import React, { useMemo, useRef, useState } from 'react';

import {
  findNamedSpans,
  findSpanAt,
  splitByFindings,
  type ManuscriptSegment,
  type NamedSpan,
} from '#ui/lib/manuscriptMarks';
import type { DraftFinding } from '@storyboard/story-rpc';

export interface ManuscriptPerson {
  readonly name: string;
  readonly summary: string;
}

export interface ManuscriptEditorProps {
  readonly text: string;
  readonly findings: readonly DraftFinding[];
  readonly people: readonly ManuscriptPerson[];
  readonly suggestion: string | undefined;
  readonly isReadOnly?: boolean;
  readonly onChange: (text: string) => void;
  readonly onRequestSuggestion: (caret: number) => void;
  readonly onDismissSuggestion: () => void;
  readonly onSave: () => void;
}

interface HoveredPerson {
  readonly person: ManuscriptPerson;
  readonly x: number;
  readonly y: number;
}

const sharedTextClass: string =
  'm-0 whitespace-pre-wrap break-words p-4 font-display text-[15px] leading-[1.9] tracking-normal';

const findingUnderlineClasses: Readonly<Record<DraftFinding['severity'], string>> = {
  error: 'decoration-sb-fg-error',
  warning: 'decoration-sb-border-warning',
  info: 'decoration-sb-fg-muted',
};

function renderSegments(segments: readonly ManuscriptSegment[]): React.ReactNode[] {
  return segments.map((segment: ManuscriptSegment) => (
    <span
      key={segment.start}
      data-start={segment.start}
      className={
        segment.finding === undefined
          ? undefined
          : clsx('underline decoration-wavy decoration-2 underline-offset-4', findingUnderlineClasses[segment.finding.severity])
      }
      title={segment.finding?.message}
    >
      {segment.text}
    </span>
  ));
}

function offsetAtPoint(overlay: HTMLElement, textarea: HTMLTextAreaElement, x: number, y: number): number | undefined {
  const previousPointerEvents: string = textarea.style.pointerEvents;
  textarea.style.pointerEvents = 'none';
  const range: Range | null = document.caretRangeFromPoint?.(x, y) ?? null;
  textarea.style.pointerEvents = previousPointerEvents;

  const container: Node | undefined = range?.startContainer;
  const segment: HTMLElement | null | undefined = container?.parentElement?.closest<HTMLElement>('[data-start]');
  if (range === null || segment === null || segment === undefined || !overlay.contains(segment)) {
    return undefined;
  }
  return Number(segment.dataset.start) + range.startOffset;
}

export function ManuscriptEditor(props: ManuscriptEditorProps): React.ReactElement {
  const { text, findings, people, suggestion, isReadOnly = false } = props;
  const textareaRef: React.RefObject<HTMLTextAreaElement> = useRef<HTMLTextAreaElement>(null);
  const overlayRef: React.RefObject<HTMLDivElement> = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState<number>(0);
  const [hovered, setHovered] = useState<HoveredPerson | undefined>(undefined);

  const nameSpans: NamedSpan[] = useMemo(
    () => findNamedSpans(text, people.map((person: ManuscriptPerson): string => person.name)),
    [text, people],
  );
  const beforeCaret: ManuscriptSegment[] = useMemo(
    () => splitByFindings(text.slice(0, caret), findings),
    [text, caret, findings],
  );
  const afterCaret: ManuscriptSegment[] = useMemo(
    () =>
      splitByFindings(text, findings)
        .filter((segment: ManuscriptSegment): boolean => segment.start + segment.text.length > caret)
        .map((segment: ManuscriptSegment): ManuscriptSegment => {
          const cut: number = Math.max(0, caret - segment.start);
          return { ...segment, text: segment.text.slice(cut), start: segment.start + cut };
        }),
    [text, caret, findings],
  );

  const acceptSuggestion = (): void => {
    if (suggestion === undefined) {
      return;
    }
    const next: string = `${text.slice(0, caret)}${suggestion}${text.slice(caret)}`;
    const nextCaret: number = caret + suggestion.length;
    props.onChange(next);
    props.onDismissSuggestion();
    setCaret(nextCaret);
    requestAnimationFrame(() => textareaRef.current?.setSelectionRange(nextCaret, nextCaret));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    const isSaveShortcut: boolean = (event.metaKey || event.ctrlKey) && event.key === 's';
    const isSuggestionShortcut: boolean = event.ctrlKey && event.code === 'Space';
    if (isSaveShortcut) {
      event.preventDefault();
      props.onSave();
    } else if (isSuggestionShortcut) {
      event.preventDefault();
      props.onRequestSuggestion(event.currentTarget.selectionStart);
    } else if (event.key === 'Tab' && suggestion !== undefined) {
      event.preventDefault();
      acceptSuggestion();
    } else if (event.key === 'Escape' && suggestion !== undefined) {
      props.onDismissSuggestion();
    }
  };

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const overlay: HTMLDivElement | null = overlayRef.current;
    const textarea: HTMLTextAreaElement | null = textareaRef.current;
    if (overlay === null || textarea === null) {
      return;
    }
    const offset: number | undefined = offsetAtPoint(overlay, textarea, event.clientX, event.clientY);
    const span: NamedSpan | undefined = offset === undefined ? undefined : findSpanAt(nameSpans, offset);
    const person: ManuscriptPerson | undefined =
      span === undefined ? undefined : people.find((candidate: ManuscriptPerson): boolean => candidate.name === span.name);
    setHovered(person === undefined ? undefined : { person, x: event.clientX, y: event.clientY });
  };

  return (
    <div
      className="relative min-h-[24rem] overflow-hidden rounded-lg border border-sb-border bg-sb-bg lg:min-h-[60vh]"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHovered(undefined)}
    >
      <div
        ref={overlayRef}
        aria-hidden
        className={clsx(sharedTextClass, 'pointer-events-none absolute inset-0 overflow-hidden text-sb-fg')}
      >
        {renderSegments(beforeCaret)}
        {suggestion === undefined ? null : (
          <span data-ghost className="text-sb-fg-muted">
            {suggestion}
          </span>
        )}
        {renderSegments(afterCaret)}
        {'\n'}
      </div>
      <textarea
        ref={textareaRef}
        aria-label="원고"
        value={text}
        readOnly={isReadOnly}
        spellCheck={false}
        onChange={(event) => {
          props.onChange(event.target.value);
          setCaret(event.target.selectionStart);
          if (suggestion !== undefined) {
            props.onDismissSuggestion();
          }
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onScroll={(event) => {
          if (overlayRef.current !== null) {
            overlayRef.current.scrollTop = event.currentTarget.scrollTop;
          }
        }}
        onKeyDown={handleKeyDown}
        className={clsx(
          sharedTextClass,
          'absolute inset-0 h-full w-full resize-none overflow-auto border-0 bg-transparent text-transparent caret-sb-fg outline-none selection:bg-sb-border-focus/40',
        )}
      />
      {hovered === undefined ? null : (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-10 max-w-xs rounded-md border border-sb-border bg-sb-bg-widget px-2.5 py-1.5 text-xs text-sb-fg shadow-cardRest"
          style={{ left: hovered.x + 12, top: hovered.y + 16 }}
        >
          <b className="block">{hovered.person.name}</b>
          <span className="text-sb-fg-muted">{hovered.person.summary}</span>
        </div>
      )}
    </div>
  );
}
