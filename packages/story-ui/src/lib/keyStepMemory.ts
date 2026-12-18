const skippedKeyStepStorageKey: string = 'storyboard.firstRun.keySkipped';
const skippedMark: string = 'yes';

export function hasSkippedKeyStepInThisWindow(): boolean {
  try {
    return window.sessionStorage.getItem(skippedKeyStepStorageKey) === skippedMark;
  } catch {
    return false;
  }
}

export function rememberSkippedKeyStepWhereStorageIsAllowed(): void {
  try {
    window.sessionStorage.setItem(skippedKeyStepStorageKey, skippedMark);
  } catch {
    return;
  }
}
