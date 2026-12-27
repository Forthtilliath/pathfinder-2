/** Equipment: money, runes and the shop. */
import { useMemo, useState } from "preact/hooks";
import { MAX_EARNED, MAX_QUANTITY } from "../../lib/builder/draft";
import { chosenOptions, favoredWeapons, pick } from "../../lib/builder/rules";
import { buildSheet, formatMoney } from "../../lib/builder/sheet";
import { weaponRank } from "../../lib/builder/strikes";
import { classRanks } from "../../lib/builder/levels";
import type { ItemOption, Rune } from "../../lib/builder/types";
import type { StepProps } from "./context";
import { ChoiceRow } from "./fields";
import OptionPicker from "./OptionPicker";

type Shelf = "weapon" | "armor" | "shield" | "gear";
const SHELVES: { value: Shelf; label: string }[] = [
  { value: "weapon", label: "Armes" },
  { value: "armor", label: "Armure" },
  { value: "shield", label: "Bouclier" },
  { value: "gear", label: "Matériel" },
];
const RUNE_FIELDS: { rune: Rune; label: string }[] = [
  { rune: "attack", label: "Armes : bonus d'attaque" },
  { rune: "striking", label: "Armes : dés de dégâts en plus" },
  { rune: "armor", label: "Armure : bonus à la CA" },
  { rune: "resilient", label: "Armure : bonus aux sauvegardes" },
];
const ADVENTURER_PACK = "panoplie-d-aventurier";

/** Shop entry: price first, then the item's own numbers. */
const priced = (i: ItemOption): ItemOption => ({ ...i, meta: [formatMoney(i.price), i.meta].filter(Boolean).join(" · ") });

export function EquipmentStep({ draft, data, ix, update }: StepProps) {
  const [shelf, setShelf] = useState<Shelf>("weapon");
  const [showAll, setShowAll] = useState(false);
  const cls = pick(ix.classes, draft.classId);
  const sheet = buildSheet(draft, ix);
  const favored = favoredWeapons(draft, ix);

  const options = useMemo(() => {
    const favoredIds = new Set(favored.map((w) => w.id));
    const ranks = classRanks(draft, cls, chosenOptions(draft, cls));
    const usable = (i: ItemOption): boolean => {
      if (i.weapon) return weaponRank(i.weapon, draft, ranks, favoredIds.has(i.id)) > 0;
      const category = i.armor?.category;
      return !category || ranks[category] > 0;
    };
    const owned = new Set([draft.armor, ...draft.weapons]);
    return data.items.filter((i) => i.kind === shelf && (showAll || !cls || usable(i) || owned.has(i.id))).map(priced);
  }, [data, shelf, showAll, cls, draft.level, draft.choices, draft.deity, draft.armor, draft.weapons]);

  const setQuantity = (id: string, quantity: number) =>
    update({ gear: draft.gear.map((g) => (g.id === id ? { id, quantity: Math.max(0, Math.min(MAX_QUANTITY, quantity)) } : g)) });
  const setGear = (ids: string[]) => update({ gear: ids.map((id) => draft.gear.find((g) => g.id === id) ?? { id, quantity: 1 }) });

  return (
    <>
      <p class="money" data-over={sheet.money < 0} aria-live="polite">
        Il vous reste <strong>{formatMoney(sheet.money)}</strong>
        <span> · Encombrement {sheet.bulk}</span>
      </p>
      {sheet.overloaded && <p class="builder-note">Vous êtes surchargé : votre personnage sera ralenti. Retirez du poids ou montez la Force.</p>}
      {draft.level > 1 && (
        <div class="equipment-gains">
          <label>
            Argent gagné en jeu (po)
            <input type="number" inputMode="numeric" min={0} max={MAX_EARNED} value={draft.earned} onChange={(e) => update({ earned: Math.max(0, Math.min(MAX_EARNED, Math.trunc(Number(e.currentTarget.value)) || 0)) })} />
          </label>
          {RUNE_FIELDS.map(({ rune, label }) => (
            <label key={rune}>
              {label}
              <select value={draft.runes[rune]} onChange={(e) => update({ runes: { ...draft.runes, [rune]: Number(e.currentTarget.value) } })}>
                {[0, 1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n ? `+${n}` : "Aucun"}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <p class="builder-hint">Les runes d'arme s'appliquent à toutes vos attaques, sauf aux bombes. Notez les autres objets magiques à l'étape « Détails ».</p>
        </div>
      )}
      <ChoiceRow legend="Rayon" options={SHELVES} value={shelf} onChange={(v) => v && setShelf(v)} />
      {(shelf === "weapon" || shelf === "armor") && cls && (
        <label class="builder-check">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.currentTarget.checked)} />
          Montrer aussi ce que votre classe ne sait pas utiliser
        </label>
      )}

      {shelf === "weapon" && (
        <>
          {favored.length > 0 && (
            <p class="builder-hint">
              Vous êtes qualifié avec l'arme de prédilection de votre divinité : <strong>{favored.map((w) => w.name).join(", ")}</strong>.
            </p>
          )}
          <OptionPicker title="Armes" options={options} selected={draft.weapons} max={null} onChange={(weapons) => update({ weapons })} />
        </>
      )}
      {(shelf === "armor" || shelf === "shield") && (
        <>
          <OptionPicker
            key={shelf}
            title={shelf === "armor" ? "Armure" : "Bouclier"}
            options={options}
            selected={draft[shelf] ? [draft[shelf]] : []}
            onChange={([id]) => update({ [shelf]: id })}
          />
          {draft[shelf] && (
            <button type="button" class="builder-button small" onClick={() => update({ [shelf]: null })}>
              {shelf === "armor" ? "Retirer l'armure" : "Retirer le bouclier"}
            </button>
          )}
        </>
      )}
      {shelf === "gear" && (
        <>
          {!draft.gear.some((g) => g.id === ADVENTURER_PACK) && ix.items.has(ADVENTURER_PACK) && (
            <button type="button" class="builder-button" onClick={() => setGear([...draft.gear.map((g) => g.id), ADVENTURER_PACK])}>
              Ajouter la panoplie d'aventurier : l'essentiel en un clic
            </button>
          )}
          {draft.gear.length > 0 && (
            <ul class="gear-list">
              {draft.gear.map((g) => (
                <li key={g.id}>
                  <label>
                    {ix.items.get(g.id)?.name}
                    <input type="number" min={1} max={MAX_QUANTITY} value={g.quantity} onChange={(e) => setQuantity(g.id, Math.trunc(Number(e.currentTarget.value)) || 1)} />
                  </label>
                  <button type="button" class="builder-button small" onClick={() => setQuantity(g.id, 0)}>
                    Retirer<span class="visually-hidden"> : {ix.items.get(g.id)?.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <OptionPicker title="Matériel" options={options} selected={draft.gear.map((g) => g.id)} max={null} onChange={setGear} />
        </>
      )}
    </>
  );
}
