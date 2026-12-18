import { isAbsolute, resolve, sep } from 'node:path';

import type { StoryUri } from '@storyboard/story-format';

const isWindows: boolean = sep === '\\';
const fileUriPrefix: string = 'file://';

export class NodeUri implements StoryUri {
  public readonly scheme: string = 'file';
  public readonly authority: string = '';
  public readonly query: string = '';
  public readonly fragment: string = '';

  private constructor(public readonly path: string) {}

  public static file(osPath: string): NodeUri {
    const absolute: string = isAbsolute(osPath) ? osPath : resolve(osPath);
    const posix: string = absolute.split(sep).join('/');
    return new NodeUri(posix.startsWith('/') ? posix : `/${posix}`);
  }

  public static parse(text: string): NodeUri {
    if (!text.startsWith(fileUriPrefix)) {
      throw new Error(`파일 주소가 아닙니다: ${text}`);
    }
    return new NodeUri(text.slice(fileUriPrefix.length));
  }

  public get fsPath(): string {
    if (!isWindows) {
      return this.path;
    }
    return this.path.replace(/^\//, '').split('/').join('\\');
  }

  public with(change: { readonly path?: string }): NodeUri {
    return change.path === undefined ? this : new NodeUri(change.path);
  }

  public toString(): string {
    return `${fileUriPrefix}${this.path}`;
  }

  public toJSON(): unknown {
    return { scheme: this.scheme, path: this.path };
  }
}
