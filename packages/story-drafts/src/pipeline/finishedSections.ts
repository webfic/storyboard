import type {
  FinishedSection,
  SceneExpansionProgress,
} from '#drafts/pipeline/sceneGenerationTypes';

export class FinishedSections {
  private readonly sections: (FinishedSection | undefined)[];
  private startedCount: number;
  private stoppedSection: number | undefined;
  private isStopped: boolean = false;
  private wakeWaiting: (() => void)[] = [];

  public constructor(sectionCount: number, resumed: SceneExpansionProgress | undefined) {
    this.sections = Array.from(
      { length: sectionCount },
      (_, index) => resumed?.sections[index] ?? undefined,
    );
    this.startedCount = this.list().length;
  }

  public has(index: number): boolean {
    return this.sections[index] !== undefined;
  }

  public getText(index: number): string | undefined {
    return this.sections[index]?.text;
  }

  public list(): FinishedSection[] {
    return this.sections.filter((section) => section !== undefined);
  }

  public countNextStarted(): number {
    this.startedCount += 1;
    return this.startedCount;
  }

  public record(index: number, section: FinishedSection): void {
    this.sections[index] = section;
    this.wakeAll();
  }

  public stopAt(index: number): void {
    this.isStopped = true;
    if (!this.has(index)) {
      this.stoppedSection ??= index + 1;
    }
    this.wakeAll();
  }

  public hasStopped(): boolean {
    return this.isStopped;
  }

  public async waitForText(index: number): Promise<string | undefined> {
    while (!this.has(index) && !this.isStopped) {
      await new Promise<void>((wake) => {
        this.wakeWaiting.push(wake);
      });
    }

    return this.getText(index);
  }

  public toProgress(): SceneExpansionProgress {
    return {
      sections: this.sections.map((section) => section ?? null),
      ...(this.stoppedSection === undefined ? {} : { stoppedSection: this.stoppedSection }),
    };
  }

  private wakeAll(): void {
    const waiting: (() => void)[] = this.wakeWaiting;
    this.wakeWaiting = [];
    waiting.forEach((wake) => wake());
  }
}
