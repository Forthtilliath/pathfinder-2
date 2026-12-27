import type { RulesIndex } from "../../lib/builder/rules";
import type { BuilderData, Draft } from "../../lib/builder/types";

/** What every step receives. */
export interface StepProps {
  draft: Draft;
  data: BuilderData;
  ix: RulesIndex;
  /** Merges the changes, then removes the choices they make impossible. */
  update: (changes: Partial<Draft>) => void;
}

/** Adds or removes an id. */
export const toggle = <T>(list: T[], value: T): T[] => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
