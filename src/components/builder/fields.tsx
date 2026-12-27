import { useId } from "preact/hooks";
import type { StepProps } from "./context";

export function TextField({
  label,
  value,
  max,
  hint,
  placeholder,
  multiline,
  onInput,
}: {
  label: string;
  value: string;
  max: number;
  hint?: string;
  placeholder?: string;
  multiline?: boolean;
  onInput: (value: string) => void;
}) {
  const id = useId();
  const shared = { id, value, maxLength: max, placeholder, "aria-describedby": hint ? `${id}-hint` : undefined };
  return (
    <div class="builder-field">
      <label for={id}>{label}</label>
      {multiline ? (
        <textarea {...shared} rows={3} onInput={(e) => onInput(e.currentTarget.value)} />
      ) : (
        <input {...shared} type="text" autocomplete="off" onInput={(e) => onInput(e.currentTarget.value)} />
      )}
      {hint && (
        <p class="builder-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function DeityField({ draft, data, update, hint }: Pick<StepProps, "draft" | "data" | "update"> & { hint?: string }) {
  const id = useId();
  return (
    <div class="builder-field">
      <label for={id}>Divinité</label>
      <select id={id} value={draft.deity ?? ""} onChange={(e) => update({ deity: e.currentTarget.value || null })}>
        <option value="">Aucune</option>
        {data.deities.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      {hint && <p class="builder-hint">{hint}</p>}
      {draft.deity && (
        <a class="pick-link" href={`/divinites/${draft.deity}/`} target="_blank" rel="noopener">
          Lire la fiche de la divinité<span class="visually-hidden"> (nouvel onglet)</span>
        </a>
      )}
    </div>
  );
}

/** A row of exclusive choices drawn as buttons. */
export function ChoiceRow<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: T; label: string; disabled?: boolean }[];
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <fieldset class="choice-row">
      <legend>{legend}</legend>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} disabled={o.disabled} onClick={() => onChange(value === o.value ? null : o.value)}>
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}
