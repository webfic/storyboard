export interface StoryboardHostBridge {
  readonly send: (message: unknown) => void;
  readonly onMessage: (listener: (message: unknown) => void) => () => void;
  readonly readCurrentWork: () => Promise<unknown>;
}

declare global {
  interface Window {
    readonly storyboardHost: StoryboardHostBridge;
  }
}
