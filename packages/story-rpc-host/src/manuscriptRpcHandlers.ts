import type { LoadExportSourceResult, ManuscriptManager } from '@storyboard/story-app';
import type { StoryUri } from '@storyboard/story-format';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface ManuscriptRpcDependencies {
  readonly manuscript: Pick<ManuscriptManager, 'loadExportSource'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

export class ManuscriptRpc {
  public constructor(private readonly deps: ManuscriptRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'manuscript.export': this.export,
    };
  }

  private readonly export = async (): Promise<StoryboardResponsePayload<'manuscript.export'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    if (root === undefined) {
      return { isReady: false, reason: 'no-work' };
    }

    const source: LoadExportSourceResult = await this.deps.manuscript.loadExportSource(root);
    if (source.ok) {
      return { isReady: true, projectName: source.projectName, markdown: source.markdown };
    }
    return source.kind === 'missing_volume'
      ? { isReady: false, reason: 'not-assembled' }
      : { isReady: false, reason: 'failed', message: source.message };
  };
}
