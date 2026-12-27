import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import type { Option } from "../../lib/builder/types";
import { normalize } from "../../lib/normalize";
import type { ActionCost } from "../../lib/types";
import ActionGlyph from "../ActionGlyph.tsx";

type Pickable = Option & { cost?: ActionCost };

const STEP = 24;
const RARITY_NAMES = { common: "", uncommon: "Peu courant", rare: "Rare", unique: "Unique" };

function Card({ option, selected, disabled, onPick }: { option: Pickable; selected: boolean; disabled: boolean; onPick: () => void }) {
  return (
    <li class="pick-card" data-selected={selected}>
      <button type="button" class="pick-main" aria-pressed={selected} disabled={disabled} onClick={onPick}>
        <span class="pick-name">
          <span class="entry-name" data-rarity={option.rarity}>
            {option.name}
          </span>
          {option.cost && <ActionGlyph cost={option.cost} />}
          {RARITY_NAMES[option.rarity] && <span class="pick-rarity">{RARITY_NAMES[option.rarity]}</span>}
        </span>
        {option.meta && <span class="pick-meta">{option.meta}</span>}
        {option.excerpt && <span class="pick-excerpt">{option.excerpt}</span>}
      </button>
      <a class="pick-link" href={`/${option.path}/`} target="_blank" rel="noopener">
        Lire la fiche<span class="visually-hidden"> : {option.name} (nouvel onglet)</span>
      </a>
    </li>
  );
}

/**
 * Picks one or several options from a list. With a single pick, the list folds
 * once the choice is made, so a finished step stays short.
 */
export default function OptionPicker<T extends Pickable>({
  title,
  hint,
  options,
  selected,
  max = 1,
  multiple = false,
  onChange,
}: {
  title: string;
  hint?: string;
  options: T[];
  selected: string[];
  /** null: as many as wanted, no counter. */
  max?: number | null;
  /** The list stays open and shows its counter even when only one can be picked. */
  multiple?: boolean;
  onChange: (ids: string[]) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [showRare, setShowRare] = useState(false);
  const [limit, setLimit] = useState(STEP);
  const [open, setOpen] = useState(false);
  const changeButton = useRef<HTMLButtonElement>(null);
  const justPicked = useRef(false);

  const single = max === 1 && !multiple;
  const folded = single && selected.length === 1 && !open;
  const hasRare = useMemo(() => options.some((o) => o.rarity !== "common") && options.some((o) => o.rarity === "common"), [options]);

  // The list disappears under the pressed button: keep the keyboard where the choice now is.
  useEffect(() => {
    if (folded && justPicked.current) changeButton.current?.focus();
    justPicked.current = false;
  }, [folded]);

  const results = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      if (selected.includes(o.id)) return true;
      if (hasRare && !showRare && o.rarity !== "common") return false;
      const text = normalize(`${o.name} ${o.meta ?? ""}`);
      return words.every((w) => text.includes(w));
    });
  }, [options, query, showRare, hasRare, selected]);

  const pickOne = (optionId: string) => {
    if (single) {
      justPicked.current = true;
      setOpen(false);
      setQuery("");
      onChange([optionId]);
    } else {
      onChange(selected.includes(optionId) ? selected.filter((s) => s !== optionId) : [...selected, optionId]);
    }
  };

  const shown = folded ? options.filter((o) => selected.includes(o.id)) : results.slice(0, limit);
  const full = !single && max !== null && selected.length >= max;

  return (
    <section class="picker" aria-labelledby={id}>
      <div class="picker-head">
        <h3 id={id}>{title}</h3>
        {!single && max !== null && (
          <span class="picker-count" data-done={selected.length === max} data-over={selected.length > max}>
            {selected.length} / {max}
          </span>
        )}
        {folded && (
          <button type="button" class="builder-button small" ref={changeButton} onClick={() => setOpen(true)}>
            Changer<span class="visually-hidden"> : {title}</span>
          </button>
        )}
      </div>
      {hint && !folded && <p class="builder-hint">{hint}</p>}
      {!folded && (options.length > 8 || hasRare) && (
        <div class="picker-tools">
          {options.length > 8 && (
            <label class="filter-field">
              <span class="visually-hidden">Filtrer : {title}</span>
              <input
                type="search"
                value={query}
                placeholder="Filtrer par nom…"
                autocomplete="off"
                onInput={(e) => {
                  setQuery(e.currentTarget.value);
                  setLimit(STEP);
                }}
              />
            </label>
          )}
          {hasRare && (
            <label class="builder-check">
              <input type="checkbox" checked={showRare} onChange={(e) => setShowRare(e.currentTarget.checked)} />
              Montrer les options moins courantes (à valider avec votre MJ)
            </label>
          )}
        </div>
      )}
      {shown.length ? (
        <ul class="pick-list" data-folded={folded}>
          {shown.map((o) => (
            <Card key={o.id} option={o} selected={selected.includes(o.id)} disabled={full && !selected.includes(o.id)} onPick={() => pickOne(o.id)} />
          ))}
        </ul>
      ) : (
        <p class="empty-state">Aucun résultat. Raccourcissez la recherche ou montrez les options moins courantes.</p>
      )}
      {!folded && results.length > limit && (
        <button type="button" class="load-more" onClick={() => setLimit((l) => l + STEP * 2)}>
          Afficher plus ({results.length - limit} restants)
        </button>
      )}
    </section>
  );
}
