/** The choices of each level gained, one level at a time. */
import { useMemo, useState } from "preact/hooks";
import { ATTRIBUTE_NAMES } from "../../lib/builder/attributes";
import { gainedLevels, groupRank, increasedSkills, LEVEL_BOOSTS, levelChoices, saveOptions } from "../../lib/builder/levels";
import { ancestryFeatIds, featFits, type FeatSlot, increasable, pick, takenFeats, trainedSkills } from "../../lib/builder/rules";
import { RANK_NAMES, SAVE_NAMES } from "../../lib/builder/sheet";
import { levelMissing } from "../../lib/builder/steps";
import { ATTRIBUTES, type ClassLevel, type ClassOption, type FeatOption, type LevelChoices, type RankValue } from "../../lib/builder/types";
import { type StepProps, toggle } from "./context";
import { ChoiceRow } from "./fields";
import OptionPicker from "./OptionPicker";

const FEAT_SLOTS: { slot: FeatSlot; title: string }[] = [
  { slot: "classFeat", title: "Don de classe" },
  { slot: "ancestryFeat", title: "Don ancestral" },
  { slot: "generalFeat", title: "Don général" },
  { slot: "skillFeat", title: "Don de compétence" },
];

const withLevel = (f: FeatOption): FeatOption => ({ ...f, meta: [`Niveau ${f.level}`, f.meta].filter(Boolean).join(" · ") });

export function LevelsStep(props: StepProps) {
  const { draft, ix, update } = props;
  const cls = pick(ix.classes, draft.classId);
  const levels = gainedLevels(cls, draft);
  const [chosen, setChosen] = useState<number | null>(null);
  // Opens on the first level with something left to choose.
  const [first] = useState(() => levels.find((l) => levelMissing(draft, ix, l.level).length)?.level ?? draft.level);
  const gains = levels.find((l) => l.level === (chosen ?? first)) ?? levels.at(-1);
  if (!cls || !gains) return <p>Choisissez d'abord une classe.</p>;
  const missing = levelMissing(draft, ix, gains.level);
  return (
    <>
      <fieldset class="choice-row">
        <legend>Niveau à compléter</legend>
        {levels.map(({ level }) => (
          <button key={level} type="button" aria-pressed={level === gains.level} onClick={() => setChosen(level)}>
            {level}
            {levelMissing(draft, ix, level).length === 0 && (
              <>
                <span aria-hidden="true"> ✓</span>
                <span class="visually-hidden"> (complet)</span>
              </>
            )}
          </button>
        ))}
      </fieldset>
      <p class="builder-hint" aria-live="polite">
        {missing.length ? `Niveau ${gains.level}, il reste : ${missing.join(", ")}.` : `Le niveau ${gains.level} est complet.`}
      </p>
      <LevelPanel
        key={gains.level}
        {...props}
        cls={cls}
        gains={gains}
        onChange={(changes) => update({ levels: { ...draft.levels, [gains.level]: { ...levelChoices(draft, gains.level), ...changes } } })}
      />
    </>
  );
}

function LevelPanel({ draft, ix, update, cls, gains, onChange }: StepProps & { cls: ClassOption; gains: ClassLevel; onChange: (changes: Partial<LevelChoices>) => void }) {
  const { level } = gains;
  const c = levelChoices(draft, level);
  const [archetypes, setArchetypes] = useState(false);
  const feats = useMemo(() => {
    const ancestry = new Set(ancestryFeatIds(draft, ix));
    const list = (slot: FeatSlot) => {
      const taken = takenFeats(draft, ix, level, slot);
      return [...ix.feats.values()]
        .filter((f) => !taken.has(f.id) && featFits(slot, f, level, cls, ancestry) && (slot !== "classFeat" || archetypes || f.category !== "Archétype" || f.id === c.classFeat))
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, "fr"))
        .map(withLevel);
    };
    return Object.fromEntries(FEAT_SLOTS.map(({ slot }) => [slot, gains[slot] ? list(slot) : []])) as Record<FeatSlot, FeatOption[]>;
  }, [ix, level, cls, draft, archetypes]);
  const ranks = increasedSkills(draft, trainedSkills(draft, ix), level - 1);
  const groups = useMemo(() => [...new Set([...ix.items.values()].flatMap((i) => (i.weapon && i.weapon.group !== "Bombe" ? [i.weapon.group] : [])))].filter(Boolean).sort((a, b) => a.localeCompare(b, "fr")), [ix]);

  return (
    <>
      {gains.boosts && (
        <section class="boost-group">
          <h3>
            Primes d'attributs{" "}
            <span class="picker-count" data-done={c.boosts.length === LEVEL_BOOSTS}>
              {c.boosts.length} / {LEVEL_BOOSTS}
            </span>
          </h3>
          <fieldset class="choice-row">
            <legend>Quatre attributs différents. À partir de +4, il faut deux primes pour gagner +1.</legend>
            {ATTRIBUTES.map((a) => {
              const on = c.boosts.includes(a);
              return (
                <button key={a} type="button" aria-pressed={on} disabled={!on && c.boosts.length >= LEVEL_BOOSTS} onClick={() => onChange({ boosts: toggle(c.boosts, a) })}>
                  {ATTRIBUTE_NAMES[a]}
                </button>
              );
            })}
          </fieldset>
        </section>
      )}
      {gains.saveRank && (
        <ChoiceRow
          legend={`Jet de sauvegarde qui devient ${RANK_NAMES[gains.saveRank].toLowerCase()}`}
          options={saveOptions(draft, gains, cls).map((s) => ({ value: s, label: SAVE_NAMES[s] }))}
          value={c.save}
          onChange={(save) => onChange({ save })}
        />
      )}
      {level === 5 && groupRank(draft, "simple") > 0 && (
        <ChoiceRow legend="Groupe d'armes que vous maîtrisez" options={groups.map((g) => ({ value: g, label: g }))} value={draft.weaponGroup} onChange={(weaponGroup) => update({ weaponGroup })} />
      )}
      {gains.skillIncrease && (
        <ChoiceRow
          legend="Amélioration de compétence"
          options={increasable(draft, ix, level).map((id) => ({
            value: id,
            label: `${ix.skills.get(id)?.name} (${RANK_NAMES[((ranks.get(id) ?? 0) + 1) as RankValue].toLowerCase()})`,
          }))}
          value={c.skillIncrease}
          onChange={(skillIncrease) => onChange({ skillIncrease })}
        />
      )}
      {FEAT_SLOTS.filter(({ slot }) => gains[slot]).map(({ slot, title }) => (
        <div key={slot}>
          {slot === "classFeat" && (
            <label class="builder-check">
              <input type="checkbox" checked={archetypes} onChange={(e) => setArchetypes(e.currentTarget.checked)} />
              Montrer aussi les dons d'archétype
            </label>
          )}
          <OptionPicker title={title} hint="Vérifiez les prérequis indiqués : ils ne sont pas contrôlés." options={feats[slot]} selected={c[slot] ? [c[slot]] : []} onChange={([id]) => onChange({ [slot]: id })} />
        </div>
      ))}
      {gains.features.length > 0 && (
        <section class="builder-features">
          <h3>Ce que la classe vous donne au niveau {level}</h3>
          <ul>
            {gains.features.map((f) => (
              <li key={f.name}>
                <a href={`/${f.path}/`} data-preview={f.path} target="_blank" rel="noopener">
                  {f.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
