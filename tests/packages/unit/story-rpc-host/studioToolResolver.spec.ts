import * as vscode from 'vscode';
import { describe, expect, it, vi } from 'vitest';

import { StudioInvokeResolver } from '../../../../packages/story-rpc-host/src/studioToolResolver';
import type {
  StudioInvokeResolverDependencies,
  StudioInvokeResolverInput,
} from '../../../../packages/story-rpc-host/src/studioToolResolver';

const draftBody = '골목은 어둑했고, 세연은 유리병을 매만졌다.';
const baseline = [
  '---',
  'sceneStem: 01-intro',
  'format: novel',
  'generatedAt: "2026-08-06T09:00:00.000Z"',
  '---',
  draftBody,
].join('\n');
const failedByTheEngine = { ok: false, kind: 'failed', message: 'provider down' };

interface FakeDrafts {
  readonly check: ReturnType<typeof vi.fn>;
  readonly expand: ReturnType<typeof vi.fn>;
  readonly condense: ReturnType<typeof vi.fn>;
  readonly prepareAugmentation: ReturnType<typeof vi.fn>;
}

function fakeDrafts(): FakeDrafts {
  return {
    check: vi.fn(async (request: { kind: string }) =>
      request.kind === 'grammar'
        ? { ok: true, kind: 'grammar', issues: [] }
        : { ok: true, kind: 'continuity', issues: [], hasFacts: true },
    ),
    expand: vi.fn(async () => ({ ok: true, kind: 'expanded', text: '길게 풀어 쓴 초벌' })),
    condense: vi.fn(async () => ({ ok: true, kind: 'condensed', text: '줄인 초벌' })),
    prepareAugmentation: vi.fn(async () => ({ ok: true, kind: 'augmented', text: '보충한 초벌' })),
  };
}

function resolverWith(
  drafts: FakeDrafts,
  readProject: () => Promise<unknown> = async () => ({ format: 'screenplay' }),
): {
  resolve: (request: unknown) => Promise<string>;
  diagnostics: {
    publishContinuity: ReturnType<typeof vi.fn>;
    publishGrammar: ReturnType<typeof vi.fn>;
  };
} {
  const diagnostics = {
    publishContinuity: vi.fn(async () => undefined),
    publishGrammar: vi.fn(async () => undefined),
  };

  const deps = {
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
    diagnostics,
    documents: { drafts, project: { read: vi.fn(readProject) } },
  } as unknown as StudioInvokeResolverDependencies;

  const input: StudioInvokeResolverInput = {
    workspaceRoot: vscode.Uri.file('/workspace'),
    sceneStem: '01-intro',
    draftUri: vscode.Uri.file('/workspace/draft/01-intro.md'),
    baseline,
  };

  return {
    resolve: new StudioInvokeResolver(deps, input).resolve as (request: unknown) => Promise<string>,
    diagnostics,
  };
}

describe('createStudioInvokeResolver', () => {
  it('reports grammar issues and publishes them to the editor', async () => {
    const drafts = fakeDrafts();
    drafts.check.mockResolvedValue({
      ok: true,
      kind: 'grammar',
      issues: [
        { start: 0, end: 3, original: '골목은', suggestion: '골목길은', reason: '어색한 조사' },
      ],
    });
    const { resolve, diagnostics } = resolverWith(drafts);

    const report = await resolve({ tool: 'grammarCheck' });

    expect(report).toContain('[도구 결과: grammarCheck] 문제 1건');
    expect(report).toContain('어색한 조사');
    expect(report).toContain('골목길은');
    expect(diagnostics.publishGrammar).toHaveBeenCalledTimes(1);
    expect(drafts.check).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'grammar', sceneStem: '01-intro', text: baseline }),
    );
  });

  it('says the draft is clean when grammar finds nothing', async () => {
    const { resolve } = resolverWith(fakeDrafts());

    await expect(resolve({ tool: 'grammarCheck' })).resolves.toContain('문제가 없다');
  });

  it('reports continuity issues from the draft check and publishes them', async () => {
    const drafts = fakeDrafts();
    drafts.check.mockResolvedValue({
      ok: true,
      kind: 'continuity',
      hasFacts: true,
      issues: [{ severity: 'major', reason: '설정과 다른 장소', original: '골목은 어둑했고' }],
    });
    const { resolve, diagnostics } = resolverWith(drafts);

    const report = await resolve({ tool: 'continuityCheck' });

    expect(report).toContain('[도구 결과: continuityCheck] 불일치 1건');
    expect(report).toContain('설정과 다른 장소');
    expect(diagnostics.publishContinuity).toHaveBeenCalledTimes(1);
  });

  it('says there is nothing to compare when the scene has no facts', async () => {
    const drafts = fakeDrafts();
    drafts.check.mockResolvedValue({ ok: true, kind: 'continuity', issues: [], hasFacts: false });
    const { resolve, diagnostics } = resolverWith(drafts);

    await expect(resolve({ tool: 'continuityCheck' })).resolves.toContain('검사할 수 없었다');
    expect(diagnostics.publishContinuity).not.toHaveBeenCalled();
  });

  it('reports a failed continuity check as a tool failure', async () => {
    const drafts = fakeDrafts();
    drafts.check.mockResolvedValue(failedByTheEngine);
    const { resolve, diagnostics } = resolverWith(drafts);

    await expect(resolve({ tool: 'continuityCheck' })).resolves.toContain(
      '[도구 실패: continuityCheck]',
    );
    expect(diagnostics.publishContinuity).not.toHaveBeenCalled();
  });

  it('expands a span whose anchor matches the body', async () => {
    const drafts = fakeDrafts();
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'expand',
      span: { startOffset: 0, endOffset: 8, oldText: draftBody.slice(0, 8) },
    });

    expect(report).toContain('[도구 결과: expand]');
    expect(report).toContain('길게 풀어 쓴 초벌');
    expect(drafts.expand).toHaveBeenCalledWith(
      expect.objectContaining({ selectedText: draftBody.slice(0, 8), sceneStem: '01-intro' }),
    );
  });

  it('refuses a span whose anchor drifted off the body', async () => {
    const drafts = fakeDrafts();
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'expand',
      span: { startOffset: 0, endOffset: 8, oldText: '다른 문장이다' },
    });

    expect(report).toContain('[도구 실패: expand]');
    expect(drafts.expand).not.toHaveBeenCalled();
  });

  it('condenses the span through the draft desk with the format of the work', async () => {
    const drafts = fakeDrafts();
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'condense',
      span: { startOffset: 0, endOffset: draftBody.length, oldText: draftBody },
    });

    expect(report).toContain('줄인 초벌');
    expect(drafts.condense).toHaveBeenCalledWith(
      expect.objectContaining({ body: draftBody, format: 'screenplay', sceneStem: '01-intro' }),
    );
  });

  it('condenses as a novel when the project cannot be read', async () => {
    const drafts = fakeDrafts();
    const { resolve } = resolverWith(drafts, async () => {
      throw new Error('no project.json');
    });

    await resolve({
      tool: 'condense',
      span: { startOffset: 0, endOffset: draftBody.length, oldText: draftBody },
    });

    expect(drafts.condense).toHaveBeenCalledWith(expect.objectContaining({ format: 'novel' }));
  });

  it('hands over a condensed span the desk wants reviewed for being short', async () => {
    const drafts = fakeDrafts();
    drafts.condense.mockResolvedValue({
      ok: true,
      kind: 'review-required',
      text: '아주 짧게',
      candidateLength: 5,
      minimumLength: 12,
    });
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'condense',
      span: { startOffset: 0, endOffset: draftBody.length, oldText: draftBody },
    });

    expect(report).toContain('[도구 결과: condense]');
    expect(report).toContain('아주 짧게');
  });

  it('reports a condensed span the desk rejected as a tool failure', async () => {
    const drafts = fakeDrafts();
    drafts.condense.mockResolvedValue({
      ok: false,
      kind: 'rejected',
      reason: 'not-shorter',
      candidateLength: 30,
      minimumLength: 12,
    });
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'condense',
      span: { startOffset: 0, endOffset: draftBody.length, oldText: draftBody },
    });

    expect(report).toContain('[도구 실패: condense]');
  });

  it('augments the selected span of the scene with the instruction', async () => {
    const drafts = fakeDrafts();
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'augment',
      span: { startOffset: 0, endOffset: 4, oldText: draftBody.slice(0, 4) },
      instruction: '배경 묘사 보충',
    });

    expect(report).toContain('보충한 초벌');
    const request = drafts.prepareAugmentation.mock.calls[0]?.[0] as {
      sceneUri: vscode.Uri;
      scope: string;
      target: string;
      instruction: string;
    };
    expect(request.scope).toBe('selection');
    expect(request.target).toBe(draftBody.slice(0, 4));
    expect(request.instruction).toBe('배경 묘사 보충');
    expect(request.sceneUri.path).toContain('01-intro');
  });

  it('fails augment when the desk cannot read the scene', async () => {
    const drafts = fakeDrafts();
    drafts.prepareAugmentation.mockResolvedValue({
      ok: false,
      kind: 'failed',
      message: '연결된 씬 파일을 찾을 수 없습니다.',
    });
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'augment',
      span: { startOffset: 0, endOffset: 4, oldText: draftBody.slice(0, 4) },
      instruction: '배경 묘사 보충',
    });

    expect(report).toContain('[도구 실패: augment]');
  });

  it('says so when a transform comes back empty', async () => {
    const drafts = fakeDrafts();
    drafts.expand.mockResolvedValue({ ok: false, kind: 'empty' });
    const { resolve } = resolverWith(drafts);

    const report = await resolve({
      tool: 'expand',
      span: { startOffset: 0, endOffset: 8, oldText: draftBody.slice(0, 8) },
    });

    expect(report).toContain('빈 결과가 돌아왔다');
  });

  it('degrades to a failure remark when the desk call throws', async () => {
    const drafts = fakeDrafts();
    drafts.check.mockRejectedValue(new Error('provider down'));
    const { resolve } = resolverWith(drafts);

    await expect(resolve({ tool: 'grammarCheck' })).resolves.toContain('[도구 실패: grammarCheck]');
  });
});
