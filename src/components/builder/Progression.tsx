/** The story of the character, level by level, with the player's notes. */
import { useMemo } from "preact/hooks";
import { TEXT_LIMITS } from "../../lib/builder/draft";
import { progression } from "../../lib/builder/progression";
import type { StepProps } from "./context";
import { TextField } from "./fields";
import LevelHistory from "./LevelHistory";

export default function Progression({ draft, ix, update }: Pick<StepProps, "draft" | "ix" | "update">) {
  const { journal } = draft;
  // Writing a note changes no rule.
  const steps = useMemo(() => progression(draft, ix), [JSON.stringify({ ...draft, journal: null }), ix]);
  if (!steps.length) return null;
  return (
    <section class="progression" aria-labelledby="progression-title">
      <h3 id="progression-title">Son évolution, niveau par niveau</h3>
      <p class="builder-hint">D'après vos choix actuels : un sort ou un don que vous avez remplacé n'apparaît plus. Notez-y vos aventures pour vous en souvenir.</p>
      <LevelHistory
        steps={steps}
        level={draft.level}
        note={(level) => (
          <TextField
            label={`Ce qui s'est passé au niveau ${level}`}
            multiline
            value={journal[level] ?? ""}
            max={TEXT_LIMITS.journal}
            onInput={(text) => update({ journal: { ...journal, [level]: text } })}
          />
        )}
      />
    </section>
  );
}
