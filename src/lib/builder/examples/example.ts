/** A ready-made character, written with the same choices as a player's. */
import { emptyDraft } from "../draft.ts";
import { emptyLevel } from "../levels.ts";
import type { Draft, LevelChoices } from "../types.ts";

export interface Example {
  /** In the address of the builder: "?exemple=guerrier". */
  id: string;
  draft: Draft;
}

/** The choices of one level; the others stay empty. */
export const at = (changes: Partial<LevelChoices>): LevelChoices => ({ ...emptyLevel(), ...changes });

type Choices = Omit<Partial<Draft>, "classId" | "level">;

/** A character who also took the archetype of another class, with no feat added by the GM. */
export const multiclassExample = (id: string, classId: string, level: number, draft: Choices): Example => ({
  id,
  draft: { ...emptyDraft(), classId, level, bonusFeats: 0, ...draft },
});

/** The example of a class, under its id. */
export const example = (classId: string, level: number, draft: Choices): Example => multiclassExample(classId, classId, level, draft);
