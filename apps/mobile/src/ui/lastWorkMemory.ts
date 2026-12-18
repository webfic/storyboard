const lastWorkStorageKey: string = 'storyboard.mobile.lastWork';

export function readLastWorkFolder(): string | null {
  try {
    return window.localStorage.getItem(lastWorkStorageKey);
  } catch {
    return null;
  }
}

export function rememberLastWorkFolder(folder: string | null): void {
  try {
    if (folder === null) {
      window.localStorage.removeItem(lastWorkStorageKey);
    } else {
      window.localStorage.setItem(lastWorkStorageKey, folder);
    }
  } catch {
    return;
  }
}
