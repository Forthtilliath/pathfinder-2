/** Tells the player that the character is kept, and lets them save it or take a copy themselves. */
import { useEffect, useState } from "preact/hooks";
import type { SaveState } from "./useSavedCharacter";

function moment(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString() ? `à ${time}` : `le ${date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} à ${time}`;
}

export default function SaveStatus({ state, onSave, onCopy }: { state: SaveState; onSave: () => boolean; onCopy: () => void }) {
  const { savedAt, failed } = state;
  const [confirmed, setConfirmed] = useState("");
  // The confirmation only speaks of the save asked for.
  useEffect(() => {
    if (!confirmed) return;
    const timer = setTimeout(() => setConfirmed(""), 6000);
    return () => clearTimeout(timer);
  }, [confirmed]);

  return (
    <div class="save-status" data-state={failed ? "failed" : savedAt ? "saved" : "empty"}>
      <p class="save-text">
        {failed ? (
          <strong>Ce navigateur refuse d'enregistrer : gardez une copie en fichier avant de quitter la page.</strong>
        ) : savedAt ? (
          <>
            <strong>Personnage enregistré</strong> {moment(savedAt)}. Chaque changement est gardé automatiquement dans ce navigateur.
          </>
        ) : (
          "Votre personnage sera enregistré automatiquement dès votre premier choix."
        )}
      </p>
      <div class="save-actions">
        <button type="button" class="builder-button small" onClick={() => setConfirmed(onSave() ? "C'est enregistré." : "")}>
          Enregistrer
        </button>
        <button type="button" class="builder-button small" onClick={onCopy}>
          Garder une copie
        </button>
        <a class="builder-button small" href="/mes-personnages/">
          Mes personnages
        </a>
      </div>
      <p class="save-confirm" role="status">
        {confirmed}
      </p>
    </div>
  );
}
