export interface ChronologyBoardPlace {
  name: string;
  path?: string;
}

export interface ChronologyBoardItem {
  kind: 'scene' | 'event';
  id: string;
  title: string;
  time: string;
  who: string[];
  place?: ChronologyBoardPlace;
  isFlashback: boolean;
  isAgent: boolean;
  revealedIn?: string;
  path?: string;
}

export interface ChronologyBoardDay {
  label: string;
  items: ChronologyBoardItem[];
}

export interface ChronologyBoardPerson {
  id: string;
  name: string;
  path?: string;
}

export interface ChronologyBoardScene {
  stem: string;
  title: string;
  path: string;
}

export interface ChronologyBoardFinding {
  isConflict: boolean;
  message: string;
}

export interface ChronologyBoard {
  exists: boolean;
  dayOne?: string;
  date?: string;
  days: ChronologyBoardDay[];
  people: ChronologyBoardPerson[];
  unplaced: ChronologyBoardScene[];
  findings: ChronologyBoardFinding[];
  chronologyPath: string;
}
