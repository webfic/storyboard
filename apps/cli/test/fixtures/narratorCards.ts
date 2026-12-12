import yaml from 'js-yaml';

import type { NarratorCard } from '@storyboard/story-format';

export function parseNarratorCard(rawCard: string): NarratorCard {
  return yaml.load(rawCard) as NarratorCard;
}
