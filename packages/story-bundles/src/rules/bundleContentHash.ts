import { Sha256 } from '@storyboard/story-model';

const contentHashPrefix: string = 'sha256:';

const bundleFileSeparator: string = '\0';

export function computeBundleCardHash(cardText: string, statementsText: string): string {
  const digest: string = new Sha256()
    .update(cardText)
    .update(bundleFileSeparator)
    .update(statementsText)
    .digestHex();

  return `${contentHashPrefix}${digest}`;
}
