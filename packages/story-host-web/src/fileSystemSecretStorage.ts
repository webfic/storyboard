import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IFileSystem } from '@storyboard/story-host';
import type {
  StoryboardSecretStorageChangeEvent,
  StoryboardSecretStorageLike,
} from '@storyboard/story-settings';

import { WebUri } from '#host-web/webUri';

type SecretChangeListener = (event: StoryboardSecretStorageChangeEvent) => void;

export class FileSystemSecretStorage implements StoryboardSecretStorageLike {
  private readonly listeners: Set<SecretChangeListener> = new Set<SecretChangeListener>();
  private pending: Promise<unknown> = Promise.resolve();

  public constructor(
    private readonly fileSystem: IFileSystem,
    private readonly secretsFile: string,
  ) {}

  public readonly get = async (key: string): Promise<string | undefined> => (await this.readAll())[key];

  public readonly store = async (key: string, value: string): Promise<void> =>
    this.serialize(async () => {
      await this.writeAll({ ...(await this.readAll()), [key]: value });
      this.notify(key);
    });

  public readonly delete = async (key: string): Promise<void> =>
    this.serialize(async () => {
      const secrets: Record<string, string> = await this.readAll();
      delete secrets[key];
      await this.writeAll(secrets);
      this.notify(key);
    });

  public readonly onDidChange = (listener: SecretChangeListener): DisposableHandle => {
    this.listeners.add(listener);
    return { dispose: (): void => void this.listeners.delete(listener) };
  };

  private async readAll(): Promise<Record<string, string>> {
    const uri: WebUri = WebUri.file(this.secretsFile);
    if (!(await this.fileSystem.exists(uri))) {
      return {};
    }

    const parsed: unknown = JSON.parse(new TextDecoder().decode(await this.fileSystem.readFile(uri)));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`시크릿 파일을 읽을 수 없습니다: ${this.secretsFile}`);
    }
    return parsed as Record<string, string>;
  }

  private async writeAll(secrets: Record<string, string>): Promise<void> {
    await this.fileSystem.writeFile(
      WebUri.file(this.secretsFile),
      new TextEncoder().encode(`${JSON.stringify(secrets, null, 2)}\n`),
    );
  }

  private notify(key: string): void {
    for (const listener of this.listeners) {
      listener({ key });
    }
  }

  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const next: Promise<T> = this.pending.then(operation, operation);
    this.pending = next.catch(() => undefined);
    return next;
  }
}
