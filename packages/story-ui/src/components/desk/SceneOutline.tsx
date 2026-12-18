import clsx from 'clsx';
import React from 'react';

import { CostBadge } from '#ui/components/ui/CostBadge';
import { usageAmountOf } from '#ui/lib/messaging';
import type { SceneChapterGroup } from '#ui/lib/sceneChapters';
import type { SceneListItem, UsageSummaryByEntity } from '#ui/lib/types';

export const sceneStatusLabels: Readonly<Record<SceneListItem['status'], string>> = {
  ready: '초안 있음',
  stale: '초안 있음 · 씬이 바뀜',
  missing: '초안 없음',
};

export const sceneStatusDotClasses: Readonly<Record<SceneListItem['status'], string>> = {
  ready: 'bg-sb-accent-background',
  stale: 'bg-sb-accent-character',
  missing: 'bg-sb-border',
};

export interface SceneOutlineProps {
  readonly groups: readonly SceneChapterGroup[];
  readonly selectedStem: string | undefined;
  readonly usage: UsageSummaryByEntity;
  readonly onSelect: (stem: string) => void;
}

export function sceneLabel(scene: SceneListItem): string {
  return `${String(scene.order).padStart(3, '0')} ${scene.title ?? scene.slug}`;
}

export function SceneOutline({ groups, selectedStem, usage, onSelect }: SceneOutlineProps): React.ReactElement {
  return (
    <nav aria-label="씬 목록" className="flex flex-col gap-3">
      {groups.map((group: SceneChapterGroup, groupIndex: number) => (
        <section key={group.title ?? `unplaced-${groupIndex}`} className="flex flex-col gap-1.5">
          <h2 className="m-0 text-xs font-semibold text-sb-fg-muted">{group.title ?? '장 없음'}</h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {group.scenes.map((scene: SceneListItem) => {
              const isSelected: boolean = scene.stem === selectedStem;
              return (
                <li key={scene.stem}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelect(scene.stem)}
                    className={clsx(
                      'flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border bg-sb-bg-widget px-2.5 py-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus',
                      isSelected ? 'border-sb-border-focus' : 'border-sb-border hover:border-sb-border-focus',
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-sm font-semibold leading-snug text-sb-fg">{sceneLabel(scene)}</span>
                      <CostBadge usage={usageAmountOf(usage.scenes, scene.stem)} className="shrink-0" />
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-sb-fg-muted">
                      <span aria-hidden className={clsx('inline-block h-2 w-2 rounded-full', sceneStatusDotClasses[scene.status])} />
                      {sceneStatusLabels[scene.status]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

export function ScenePicker({ groups, selectedStem, onSelect }: SceneOutlineProps): React.ReactElement {
  return (
    <label className="flex flex-col gap-1 text-xs text-sb-fg-muted">
      씬
      <select
        value={selectedStem ?? ''}
        onChange={(event) => onSelect(event.target.value)}
        className="rounded border border-sb-border bg-sb-bg-input px-2 py-1.5 text-sm text-sb-fg-input"
      >
        {groups.map((group: SceneChapterGroup, groupIndex: number) => (
          <optgroup key={group.title ?? `unplaced-${groupIndex}`} label={group.title ?? '장 없음'}>
            {group.scenes.map((scene: SceneListItem) => (
              <option key={scene.stem} value={scene.stem}>
                {sceneLabel(scene)} · {sceneStatusLabels[scene.status]}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
