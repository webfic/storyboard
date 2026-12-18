import { describe, expect, it } from 'vitest';

import { storyboardRequestPayloadSchemas } from '../../../packages/story-rpc/src/registry';

import { commands } from '@/commands/index';

const screenOnlyMethods: ReadonlySet<string> = new Set([
  'ai.generate',
  'ai.generateStream',
  'drafts.complete',
  'novel.pause',
  'novel.approve',
  'studio.chat.cancel',
  'studio.stage',
  'studio.followUp.list',
  'studio.followUp.dismiss',
  'studio.session.save',
  'studio.session.list',
  'studio.session.latest',
  'studio.session.load',
  'usage.read',
]);

const pendingVerbs: ReadonlySet<string> = new Set([]);

const methodToVerb: Readonly<Record<string, string>> = {
  'cards.list': 'card list',
  'cards.delete': 'card remove',
  'cards.pending.list': 'card apply',
  'cards.pending.apply': 'card apply',
  'cards.pending.discard': 'card discard',
  'cards.view': 'card show',
  'cards.rename': 'card rename',
  'cards.relations': 'card show',
  'cards.narrators': 'card list',
  'scenes.list': 'scene list',
  'scenes.generateDraft': 'draft generate',
  'scenes.chapters': 'outline show',
  'novel.status': 'novel generate',
  'novel.run': 'novel generate',
  'workspace.create': 'init',
  'manuscript.export': 'manuscript export',
  'drafts.read': 'draft show',
  'drafts.save': 'draft edit',
  'drafts.check': 'draft check',
  'ai.providers.list': 'apikey show',
  'ai.providers.checkConnection': 'apikey set',
  'settings.read': 'config show',
  'settings.updateDefaultProvider': 'config set',
  'settings.updateProviderModel': 'config set',
  'settings.updateProviderBaseUrl': 'config set',
  'settings.updateTaskAiConfig': 'config set',
  'settings.updateSettingValue': 'config set',
  'secrets.writeApiKey': 'apikey set',
  'secrets.deleteApiKey': 'apikey set',
  'project.readContract': 'project show',
  'project.updateContract': 'project set',
  'studio.chat.send': 'card edit',
  'studio.create': 'card create',
  'studio.proposal.apply': 'card apply',
  'interviews.start': 'card interview',
  'interviews.next': 'card interview',
  'interviews.answer': 'card interview',
  'interviews.confirm': 'card interview',
  'interviews.finish': 'card interview',
};

const screenMethods: readonly string[] = Object.keys(storyboardRequestPayloadSchemas);

describe('screen/CLI parity', () => {
  it('maps every screen method to a CLI verb, a screen-only exemption, or a tracked gap', () => {
    const unmapped: string[] = screenMethods.filter(
      (method) =>
        methodToVerb[method] === undefined &&
        !screenOnlyMethods.has(method) &&
        !pendingVerbs.has(method),
    );

    expect(unmapped).toEqual([]);
  });

  it('points every mapping at a verb the CLI actually implements', () => {
    for (const verb of Object.values(methodToVerb)) {
      expect(commands.map((command) => command.spec.verb)).toContain(verb);
    }
  });

  it('keeps the mappings and exemptions free of methods the screens no longer call', () => {
    const contracted: Set<string> = new Set(screenMethods);
    const stale: string[] = [
      ...Object.keys(methodToVerb),
      ...screenOnlyMethods,
      ...pendingVerbs,
    ].filter((method) => !contracted.has(method));

    expect(stale).toEqual([]);
  });
});
