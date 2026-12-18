const engineLockName: string = 'storyboard-engine';

export function holdEngineForThisWindow(): Promise<boolean> {
  const canLock: boolean = typeof navigator.locks?.request === 'function';
  if (!canLock) {
    return Promise.resolve(true);
  }
  return new Promise((resolve: (isHeld: boolean) => void) => {
    void navigator.locks.request(engineLockName, { ifAvailable: true }, (lock: Lock | null): Promise<void> | undefined => {
      if (lock === null) {
        resolve(false);
        return undefined;
      }
      resolve(true);
      return new Promise<void>(() => undefined);
    });
  });
}
