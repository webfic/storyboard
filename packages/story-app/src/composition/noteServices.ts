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
  const { logger } = host;

  return {
    applyNoteAbsorbUseCase: new ApplyNoteAbsorbUseCase({
      logger,
      cards: host.cards,
      cardWriter: repositories.cardWriter,
      noteAbsorb: repositories.noteAbsorb,
    }),
    exportNotesUseCase: new ExportNotesUseCase({
      logger,
      fileSystem: host.fileSystem,
      storyFeatures: repositories.storyFeatures,
      outline: repositories.outline,
    }),
    collectNotesUseCase: new CollectNotesUseCase({
      noteSources: repositories.noteSources,
      noteAbsorb: repositories.noteAbsorb,
    }),
    planNoteAbsorbUseCase: new PlanNoteAbsorbUseCase({
      logger,
      aiGateway: ai.gateway,
      storyFeatures: repositories.storyFeatures,
      noteAbsorb: repositories.noteAbsorb,
    }),
  };
}
