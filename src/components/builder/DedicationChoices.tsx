/** What the dedication feat of another class lets the player choose, under that feat. */
import { dedicationWarnings } from "../../lib/builder/archetype-checks";
import { archetypeName, asksTradition, type Dedication, dedicationGroup } from "../../lib/builder/dedications";
import { pick, skillPlan } from "../../lib/builder/rules";
import { type ArchetypeChoices, TRADITIONS } from "../../lib/builder/types";
import type { StepProps } from "./context";
import { ChoiceRow, DeityField } from "./fields";
import OptionPicker from "./OptionPicker";

export default function DedicationChoices({ ded, draft, data, ix, update }: StepProps & { ded: Dedication }) {
  const { rule, choices } = ded;
  const set = (changes: Partial<ArchetypeChoices>) => update({ archetypes: { ...draft.archetypes, [ded.id]: { ...choices, ...changes } } });
  const group = dedicationGroup(ded, ix);
  const skills = skillPlan(draft, ix).choices.get(ded.id);
  const ownDeity = pick(ix.classes, draft.classId)?.needsDeity;
  return (
    <section class="archetype" aria-label={`Archétype ${archetypeName(ded, ix)}`}>
      <h3>Archétype : {archetypeName(ded, ix)}</h3>
      {dedicationWarnings(ded, draft, ix).map((warning) => (
        <p key={warning} class="builder-note">
          {warning}
        </p>
      ))}
      {group && <OptionPicker title={group.title} hint="Seul ce que dit le don de dévouement s'applique." options={group.options} selected={choices.option ? [choices.option] : []} onChange={([option]) => set({ option: option ?? null })} />}
      {asksTradition(ded, ix) && (
        <ChoiceRow legend="Tradition magique (indiquée par votre option)" options={TRADITIONS.map((t) => ({ value: t, label: t }))} value={choices.tradition} onChange={(tradition) => set({ tradition })} />
      )}
      {skills && <ChoiceRow legend="Compétence donnée par l'archétype" options={skills.map((id) => ({ value: id, label: ix.skills.get(id)?.name ?? id }))} value={choices.skill} onChange={(skill) => set({ skill })} />}
      {rule.deity && !ownDeity && <DeityField draft={draft} data={data} update={update} hint="Sa compétence divine devient aussi la vôtre." />}
      {rule.casting && <p class="builder-hint">Les sorts de cet archétype se choisissent à l'étape « Sorts ».</p>}
      {rule.note && <p class="builder-hint">{rule.note}</p>}
    </section>
  );
}
