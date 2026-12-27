import { useEffect, useRef } from "preact/hooks";
import type { SavedCharacter } from "../../lib/builder/portfolio";

export const nameOf = (c: SavedCharacter) => c.draft.name.trim() || "Personnage sans nom";
export const formatDate = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });

interface Props {
  incoming: SavedCharacter[];
  current: SavedCharacter[];
  onReplace: () => void;
  onCopy: () => void;
  onCancel: () => void;
}

/** What a checked file holds, before anything is stored. */
export default function ImportReview({ incoming, current, onReplace, onCopy, onCancel }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [incoming]);
  const here = new Map(current.map((c) => [c.id, c]));
  const conflicts = incoming.some((c) => here.has(c.id));

  const effect = (c: SavedCharacter) => {
    const existing = here.get(c.id);
    if (!existing) return "nouveau";
    if (existing.updatedAt === c.updatedAt) return "déjà ici, même version";
    return `déjà ici, version ${c.updatedAt > existing.updatedAt ? "plus ancienne" : "plus récente"} du ${formatDate(existing.updatedAt)}`;
  };

  return (
    <section class="portfolio-import" aria-labelledby="import-title">
      <h2 id="import-title" ref={heading} tabIndex={-1}>
        Importer ces personnages ?
      </h2>
      <ul>
        {incoming.map((c) => (
          <li key={c.id}>
            <strong>{nameOf(c)}</strong>, modifié le {formatDate(c.updatedAt)} ({effect(c)})
          </li>
        ))}
      </ul>
      <div class="portfolio-actions">
        <button type="button" class="builder-button primary" onClick={onReplace}>
          {conflicts ? "Remplacer ceux d'ici" : "Importer"}
        </button>
        {conflicts && (
          <button type="button" class="builder-button" onClick={onCopy}>
            Garder les deux
          </button>
        )}
        <button type="button" class="builder-button" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </section>
  );
}
