import { cardTypes } from '#model/format/card';
import { characterRoles } from '#model/element/character';
import type { CardViewSection } from '#model/records/cardView';

export type SidebarCardSummary = {
  type: (typeof cardTypes)[number];
  id: string;
  name: string;
  uri: string;
  description?: string;
  error?: string;
  role?: (typeof characterRoles)[number];
};

export type CardPendingOrigin = 'studio' | 'interview' | 'absorb';

export interface CardPendingChangeView {
  origin: CardPendingOrigin;
  summary: string;
  sections: CardViewSection[];
}
