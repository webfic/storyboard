import { describe, expect, it } from 'vitest';

import { isStoryboardRequestMethod } from '../../../../packages/story-rpc/src/envelope';
import {
  storyboardRequestPayloadSchemas,
  storyboardResponsePayloadSchemas,
} from '../../../../packages/story-rpc/src/registry';

const expectedMethods = [
  'ai.generate',
  'ai.generateStream',
  'ai.providers.checkConnection',
  'ai.providers.list',
  'cards.delete',
  'cards.list',
  'cards.narrators',
  'cards.pending.apply',
  'cards.pending.discard',
  'cards.pending.list',
  'cards.relations',
  'cards.rename',
  'cards.view',
  'drafts.check',
  'drafts.complete',
  'drafts.read',
  'drafts.save',
  'interviews.answer',
  'interviews.confirm',
  'interviews.finish',
  'interviews.next',
  'interviews.start',
  'manuscript.export',
  'novel.approve',
  'novel.pause',
  'novel.run',
  'novel.status',
  'project.readContract',
  'project.updateContract',
  'scenes.chapters',
  'scenes.generateDraft',
  'scenes.list',
  'secrets.deleteApiKey',
  'secrets.writeApiKey',
  'settings.read',
  'settings.updateDefaultProvider',
  'settings.updateProviderBaseUrl',
  'settings.updateProviderModel',
  'settings.updateSettingValue',
  'settings.updateTaskAiConfig',
  'studio.chat.cancel',
  'studio.chat.send',
  'studio.create',
  'studio.followUp.dismiss',
  'studio.followUp.list',
  'studio.proposal.apply',
  'studio.session.latest',
  'studio.session.list',
  'studio.session.load',
  'studio.session.save',
  'studio.stage',
  'usage.read',
  'workspace.create',
];

describe('storyboard RPC registry', () => {
  it('exposes exactly the expected request methods', () => {
    expect(Object.keys(storyboardRequestPayloadSchemas).sort()).toEqual(expectedMethods);
  });

  it('exposes the same method set for responses', () => {
    expect(Object.keys(storyboardResponsePayloadSchemas).sort()).toEqual(expectedMethods);
  });

  it('isStoryboardRequestMethod agrees with the request registry', () => {
    for (const method of expectedMethods) {
      expect(isStoryboardRequestMethod(method)).toBe(true);
    }
    expect(isStoryboardRequestMethod('cards.unknown')).toBe(false);
  });
});
