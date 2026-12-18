import { describe, expect, it } from 'vitest';

import { NodeUri } from '../../../../packages/story-model/src/paths/nodeUri';

describe('NodeUri', () => {
  it('reads back the address it writes', () => {
    const written: string = NodeUri.file('/works/등대지기/character/hana.card/card.yaml').toString();

    expect(NodeUri.parse(written).path).toBe('/works/등대지기/character/hana.card/card.yaml');
    expect(NodeUri.parse(written).toString()).toBe(written);
  });

  it('refuses text that is not a file address', () => {
    expect(() => NodeUri.parse('https://example.com/card.yaml')).toThrow('파일 주소가 아닙니다');
  });
});
