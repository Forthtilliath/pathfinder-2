/** Attributes, skills and spells. */
import { ATTRIBUTE_NAMES, ATTRIBUTE_SHORT, signed } from "../../lib/builder/attributes";
import { LIST_LIMITS, TEXT_LIMITS } from "../../lib/builder/draft";
import {
  ancestrySlots,
  attributeModifiers,
  backgroundSlots,
  chosenOptions,
  FREE_BOOSTS,
  givenTradition,
  keyAttributes,
  pick,
  skillPlan,
} from "../../lib/builder/rules";
import { ATTRIBUTES, type Attribute, type Slot, TRADITIONS } from "../../lib/builder/types";
import { type StepProps, toggle } from "./context";
import { ChoiceRow } from "./fields";
import OptionPicker from "./OptionPicker";
import { useState } from "preact/hooks";
import { spellSlots, spellsToPick } from "../../lib/builder/levels";

/** The boosts of one source: fixed ones as text, open ones as rows of buttons. */
function BoostGroup({ title, slots, values, onChange }: { title: string; slots: Slot[]; values: (Attribute | null)[]; onChange: (v: (Attribute | null)[]) => void }) {
  const fixed = slots.flatMap((s) => (s.length === 1 ? s : []));
  return (
    <section class="boost-group">
      <h3>{title}</h3>
      {fixed.length > 0 && <p class="builder-hint">Déjà acquis : {fixed.map((a) => `${ATTRIBUTE_NAMES[a]} +1`).join(", ")}.</p>}
      {slots.map(
        (slot, i) =>
          slot.length > 1 && (
            <ChoiceRow
              key={i}
              legend={slot.length === ATTRIBUTES.length ? "Prime libre" : "Prime au choix"}
              options={slot.map((a) => ({ value: a, label: ATTRIBUTE_NAMES[a], disabled: values.some((v, j) => v === a && j !== i) }))}
              value={values[i] ?? null}
              onChange={(v) => onChange(slots.map((_, j) => (j === i ? v : (values[j] ?? null))))}
            />
          ),
      )}
    </section>
  );
}

export function AttributesStep({ draft, ix, update }: StepProps) {
  const ancestry = pick(ix.ancestries, draft.ancestry);
  const cls = pick(ix.classes, draft.classId);
  const mods = attributeModifiers(draft, ix);
  const keys = keyAttributes(cls, chosenOptions(draft, cls));
  return (
    <>
      {ancestry && (
        <>
          <BoostGroup
            title={`Ascendance : ${ancestry.name}`}
            slots={ancestrySlots(draft, ix)}
            values={draft.ancestryBoosts}
            onChange={(ancestryBoosts) => update({ ancestryBoosts })}
          />
          {ancestry.flaw && !draft.freeAncestryBoosts && <p class="builder-hint">Défaut de l'ascendance : {ATTRIBUTE_NAMES[ancestry.flaw]} -1.</p>}
          <label class="builder-check">
            <input
              type="checkbox"
              checked={draft.freeAncestryBoosts}
              onChange={(e) => update({ freeAncestryBoosts: e.currentTarget.checked, ancestryBoosts: [] })}
            />
            Prendre plutôt deux primes libres, sans défaut
          </label>
        </>
      )}
      {draft.background && (
        <BoostGroup
          title="Historique"
          slots={backgroundSlots(draft, ix)}
          values={draft.backgroundBoosts}
          onChange={(backgroundBoosts) => update({ backgroundBoosts })}
        />
      )}
      {cls && (
        <section class="boost-group">
          <h3>Classe : {cls.name}</h3>
          {keys.length === 1 ? (
            <p class="builder-hint">Attribut essentiel : {ATTRIBUTE_NAMES[keys[0]]} +1.</p>
          ) : (
            <ChoiceRow
              legend="Attribut essentiel"
              options={keys.map((a) => ({ value: a, label: ATTRIBUTE_NAMES[a] }))}
              value={draft.keyAttribute}
              onChange={(keyAttribute) => update({ keyAttribute })}
            />
          )}
        </section>
      )}
      <section class="boost-group">
        <h3>
          Quatre primes libres{" "}
          <span class="picker-count" data-done={draft.freeBoosts.length === FREE_BOOSTS}>
            {draft.freeBoosts.length} / {FREE_BOOSTS}
          </span>
        </h3>
        <fieldset class="choice-row">
          <legend>Quatre attributs différents</legend>
          {ATTRIBUTES.map((a) => {
            const on = draft.freeBoosts.includes(a);
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                disabled={!on && draft.freeBoosts.length >= FREE_BOOSTS}
                onClick={() => update({ freeBoosts: toggle(draft.freeBoosts, a) })}
              >
                {ATTRIBUTE_NAMES[a]} <small>{signed(mods[a])}</small>
              </button>
            );
          })}
        </fieldset>
      </section>
    </>
  );
}

export function SkillsStep({ draft, data, ix, update }: StepProps) {
  const cls = pick(ix.classes, draft.classId);
  const plan = skillPlan(draft, ix);
  const mods = attributeModifiers(draft, ix);
  const used = draft.skills.length + draft.lores.filter((l) => l.trim()).length;
  return (
    <>
      {cls?.skillChoice && (
        <ChoiceRow
          legend="Compétence de classe, une des deux"
          options={cls.skillChoice.map((id) => ({ value: id, label: ix.skills.get(id)?.name ?? id }))}
          value={draft.skillChoice}
          onChange={(skillChoice) => update({ skillChoice })}
        />
      )}
      <section aria-labelledby="skills-title">
        <div class="picker-head">
          <h3 id="skills-title">Compétences au choix</h3>
          <span class="picker-count" data-done={used === plan.picks}>
            {used} / {plan.picks}
          </span>
        </div>
        <ul class="skill-grid">
          {data.skills.map((s) => {
            const source = plan.granted.get(s.id);
            const on = !!source || draft.skills.includes(s.id);
            return (
              <li key={s.id}>
                <label class="skill-option" data-on={on}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!!source || (!on && used >= plan.picks)}
                    onChange={() => update({ skills: toggle(draft.skills, s.id) })}
                  />
                  <span>
                    {s.name}
                    <small>{source ? `par ${source}` : `${ATTRIBUTE_SHORT[s.attribute]} ${signed(mods[s.attribute])}`}</small>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h3>Connaissances</h3>
        <p class="builder-hint">Un savoir précis, par exemple « Connaissance des tavernes ». Chacune compte comme une compétence au choix.</p>
        {draft.lores.map((lore, i) => (
          <div class="lore-row" key={i}>
            <input
              type="text"
              aria-label={`Connaissance ${i + 1}`}
              value={lore}
              maxLength={TEXT_LIMITS.lore}
              placeholder="Connaissance…"
              onInput={(e) => update({ lores: draft.lores.map((l, j) => (j === i ? e.currentTarget.value : l)) })}
            />
            <button type="button" class="builder-button small" onClick={() => update({ lores: draft.lores.filter((_, j) => j !== i) })}>
              Retirer<span class="visually-hidden"> la connaissance {i + 1}</span>
            </button>
          </div>
        ))}
        {used < plan.picks && draft.lores.length < LIST_LIMITS.lores && (
          <button type="button" class="builder-button small" onClick={() => update({ lores: [...draft.lores, ""] })}>
            Ajouter une connaissance
          </button>
        )}
      </section>
    </>
  );
}

export function SpellsStep({ draft, data, ix, update }: StepProps) {
  const cls = pick(ix.classes, draft.classId);
  const [rankPicked, setRank] = useState(1);
  if (!cls?.casting) return null;
  const { casting } = cls;
  const slots = spellSlots(casting, draft.level);
  const rank = Math.min(rankPicked, slots.length);
  const others = draft.spells.filter((id) => ix.spells.get(id)?.rank !== rank);
  const available = data.spells.filter((s) => draft.tradition && s.traditions.includes(draft.tradition));
  return (
    <>
      {!givenTradition(cls, chosenOptions(draft, cls)) && (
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
            strict={false}
            onChange={(cantrips) => update({ cantrips })}
          />
          {slots.length > 1 && (
            <ChoiceRow legend="Rang des sorts" options={slots.map((_, i) => ({ value: String(i + 1), label: String(i + 1) }))} value={String(rank)} onChange={(v) => v && setRank(Number(v))} />
          )}
          <OptionPicker
            key={`spells-${draft.tradition}-${rank}`}
            title={`Sorts de rang ${rank}`}
            hint={slots[rank - 1] ? `Vous en lancez ${slots[rank - 1]} par jour. Un sort de rang inférieur peut aussi être intensifié à ce rang.` : "Vous n'avez plus d'emplacement de ce rang : ces sorts se lancent intensifiés."}
            options={available.filter((s) => !s.cantrip && s.rank === rank)}
            selected={draft.spells.filter((id) => ix.spells.get(id)?.rank === rank)}
            max={spellsToPick(casting, draft.level)[rank - 1]}
            strict={false}
            onChange={(spells) => update({ spells: [...others, ...spells] })}
          />
        </>
      )}
    </>
  );
}
