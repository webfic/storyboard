import type { StoryUri } from '@storyboard/story-format';

const fileUriPrefix: string = 'file://';

export class WebUri implements StoryUri {
  public readonly scheme: string = 'file';
  public readonly authority: string = '';
  public readonly query: string = '';
  public readonly fragment: string = '';

  private constructor(public readonly path: string) {}

  public static file(path: string): WebUri {
    const rooted: string = path.startsWith('/') ? path : `/${path}`;
    return new WebUri(WebUri.normalize(rooted));
  }

  public static parse(text: string): WebUri {
    if (!text.startsWith(fileUriPrefix)) {
      throw new Error(`파일 주소가 아닙니다: ${text}`);
    }
    return WebUri.file(text.slice(fileUriPrefix.length));
  }

  public static normalize(path: string): string {
    const segments: string[] = [];
    for (const segment of path.split('/')) {
      if (segment === '' || segment === '.') {
        continue;
      }
      if (segment === '..') {
        segments.pop();
      } else {
        segments.push(segment);
      }
    }
    return `/${segments.join('/')}`;
  }

  public get fsPath(): string {
    return this.path;
  }

  public with(change: { readonly path?: string }): WebUri {
    return change.path === undefined ? this : WebUri.file(change.path);
  }

  public toString(): string {
    return `${fileUriPrefix}${this.path}`;
  }

  public toJSON(): unknown {
    return { scheme: this.scheme, path: this.path };
  }
}
