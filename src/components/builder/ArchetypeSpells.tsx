/** The cantrips and spells an archetype lets the player pick. */
import { useState } from "preact/hooks";
import { archetypeName, archetypeSlots, archetypeTradition, type Dedication } from "../../lib/builder/dedications";
import type { ArchetypeChoices } from "../../lib/builder/types";
import type { StepProps } from "./context";
import { ChoiceRow } from "./fields";
import OptionPicker from "./OptionPicker";

export default function ArchetypeSpells({ ded, draft, data, ix, update }: StepProps & { ded: Dedication }) {
  const [rankPicked, setRank] = useState(1);
  const { choices, rule } = ded;
  const name = archetypeName(ded, ix).toLowerCase();
  const tradition = archetypeTradition(ded, ix);
  if (!rule.casting) return null;
  const set = (changes: Partial<ArchetypeChoices>) => update({ archetypes: { ...draft.archetypes, [ded.id]: { ...choices, ...changes } } });
  const slots = archetypeSlots(draft, rule.casting);
  const rank = Math.min(rankPicked, slots.length);
  const available = data.spells.filter((s) => tradition && s.traditions.includes(tradition));
  const ofRank = (r: number) => choices.spells.filter((id) => ix.spells.get(id)?.rank === r);
  return (
    <section class="archetype" aria-label={`Sorts de l'archétype ${name}`}>
      <h3>Sorts de l'archétype {name}</h3>
      {tradition ? (
        <OptionPicker title={`Tours de magie (${name})`} options={available.filter((s) => s.cantrip)} selected={choices.cantrips} max={rule.casting.cantrips} multiple onChange={(cantrips) => set({ cantrips })} />
      ) : (
        <p class="builder-note">Terminez d'abord les choix de cet archétype, sous son don de dévouement : ils disent quels sorts il lance.</p>
      )}
      {slots.length === 0 && <p class="builder-hint">Les emplacements de sorts viennent avec les dons d'incantation de l'archétype, à partir du niveau 4.</p>}
      {tradition && slots.length > 0 && (
        <>
          {slots.length > 1 && (
            <ChoiceRow legend={`Rang des sorts (${name})`} options={slots.map((_, i) => ({ value: String(i + 1), label: String(i + 1) }))} value={String(rank)} onChange={(v) => v && setRank(Number(v))} />
          )}
          <OptionPicker
            key={rank}
            title={`Sorts de rang ${rank} (${name})`}
            hint={`Vous en lancez ${slots[rank - 1]} par jour.`}
            options={available.filter((s) => !s.cantrip && s.rank === rank)}
            selected={ofRank(rank)}
            max={slots[rank - 1]}
            multiple
            onChange={(spells) => set({ spells: [...choices.spells.filter((id) => ix.spells.get(id)?.rank !== rank), ...spells] })}
          />
        </>
      )}
    </section>
  );
}
