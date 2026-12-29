/** Cantrips and spells: those the player picks, those their choices give, and the extra ones. */
import { useMemo, useState } from "preact/hooks";
import { maxSpellRank, spellSlots, spellsToPick } from "../../lib/builder/levels";
import { chosenOptions, givenSpells, givenTradition, pick } from "../../lib/builder/rules";
import { type SpellOption, TRADITIONS } from "../../lib/builder/types";
import { dedications } from "../../lib/builder/dedications";
import ArchetypeSpells from "./ArchetypeSpells";
import type { StepProps } from "./context";
import { ChoiceRow } from "./fields";
import OptionPicker from "./OptionPicker";

const Given = ({ names }: { names: string[] }) =>
  names.length > 0 ? (
    <p class="builder-given">
      Déjà donnés par vos choix : <strong>{names.join(", ")}</strong>.
    </p>
  ) : null;

const withRank = (s: SpellOption): SpellOption => ({ ...s, meta: [s.cantrip ? "Tour de magie" : `Rang ${s.rank}`, s.meta].filter(Boolean).join(" · ") });

/** The spells of the class, then those of each archetype. */
export function SpellsStep(props: StepProps) {
  return (
    <>
      <ClassSpells {...props} />
      {dedications(props.draft)
        .filter((ded) => ded.rule.casting)
        .map((ded) => (
          <ArchetypeSpells key={ded.id} ded={ded} {...props} />
        ))}
    </>
  );
}

function ClassSpells({ draft, data, ix, update }: StepProps) {
  const cls = pick(ix.classes, draft.classId);
  const [rankPicked, setRank] = useState(1);
  const highest = maxSpellRank(draft.level);
  const extras = useMemo(() => data.spells.filter((s) => s.cantrip || s.rank <= highest).map(withRank), [data, highest]);
  if (!cls?.casting) return null;
  const { casting } = cls;
  const chosen = chosenOptions(draft, cls);
  const slots = spellSlots(casting, draft.level);
  const limits = spellsToPick(casting, draft.level);
  const ofRank = (rank: number) => draft.spells.filter((id) => ix.spells.get(id)?.rank === rank);
  // Ranks without a slot are left out, unless a spell picked earlier has to be removed.
  const ranks = slots.flatMap((n, i) => (n || ofRank(i + 1).length ? [i + 1] : []));
  const rank = ranks.includes(rankPicked) ? rankPicked : ranks[0];
  // A spell already given would be a wasted pick.
  const given = new Set([...givenSpells(draft, chosen, 0), ...givenSpells(draft, chosen, rank)]);
  const picked = new Set([...draft.cantrips, ...draft.spells]);
  const available = data.spells.filter((s) => draft.tradition && s.traditions.includes(draft.tradition) && (!given.has(s.name) || picked.has(s.id)));
  return (
    <>
      {!givenTradition(cls, chosen) && (
        <ChoiceRow
          legend="Tradition magique (indiquée par votre option de classe)"
          options={TRADITIONS.map((t) => ({ value: t, label: t }))}
          value={draft.tradition}
          onChange={(tradition) => update({ tradition })}
        />
      )}
      {casting.note && <p class="builder-note">{casting.note}</p>}
      {draft.tradition && (
        <>
          <OptionPicker
            key={`cantrips-${draft.tradition}`}
            title="Tours de magie"
            options={available.filter((s) => s.cantrip)}
            selected={draft.cantrips}
            max={casting.cantrips}
            multiple
            onChange={(cantrips) => update({ cantrips })}
          />
          <Given names={givenSpells(draft, chosen, 0)} />
          {ranks.length > 1 && (
            <ChoiceRow legend="Rang des sorts" options={ranks.map((r) => ({ value: String(r), label: String(r) }))} value={String(rank)} onChange={(v) => v && setRank(Number(v))} />
          )}
          <OptionPicker
            key={`spells-${draft.tradition}-${rank}`}
            title={`Sorts de rang ${rank}`}
            hint={slots[rank - 1] ? `Vous en lancez ${slots[rank - 1]} par jour.` : "Vous n'avez plus d'emplacement de ce rang : retirez ces sorts."}
            options={available.filter((s) => !s.cantrip && s.rank === rank)}
            selected={ofRank(rank)}
            max={limits[rank - 1]}
            multiple
            onChange={(spells) => update({ spells: [...draft.spells.filter((id) => ix.spells.get(id)?.rank !== rank), ...spells] })}
          />
          <Given names={givenSpells(draft, chosen, rank)} />
        </>
      )}
      <details class="builder-extra" open={draft.extraSpells.length > 0}>
        <summary>Sorts en plus</summary>
        <OptionPicker
          title="Sorts donnés par un don, un héritage ou une école"
          hint="Ils ne comptent pas dans vos choix. Ajoutez ici aussi un sort de rang inférieur que vous lancez à un rang plus élevé."
          options={extras}
          selected={draft.extraSpells}
          max={null}
          onChange={(extraSpells) => update({ extraSpells })}
        />
      </details>
    </>
  );
}
