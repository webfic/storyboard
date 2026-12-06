import {
  ApplyNoteAbsorbUseCase,
  CollectNotesUseCase,
  ExportNotesUseCase,
  PlanNoteAbsorbUseCase,
} from '@storyboard/story-engine';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface NoteServices {
  readonly applyNoteAbsorbUseCase: ApplyNoteAbsorbUseCase;
  readonly exportNotesUseCase: ExportNotesUseCase;
  readonly collectNotesUseCase: CollectNotesUseCase;
  readonly planNoteAbsorbUseCase: PlanNoteAbsorbUseCase;
}

export function buildNoteServices(foundation: EngineFoundation): NoteServices {
  const { host, ai, repositories } = foundation;

  return {
    applyNoteAbsorbUseCase: new ApplyNoteAbsorbUseCase(host, repositories),
    exportNotesUseCase: new ExportNotesUseCase(host, repositories),
    collectNotesUseCase: new CollectNotesUseCase(repositories),
    planNoteAbsorbUseCase: new PlanNoteAbsorbUseCase(host, ai, repositories),
  };
}
