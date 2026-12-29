import { useEffect, useRef, useState } from "preact/hooks";
import { dedications } from "../../lib/builder/dedications";
import { asCopies, exportCharacters, exportFileName, MAX_FILE_BYTES, parseFile } from "../../lib/builder/exchange";
import { BUILDER_PATH, EXAMPLES_PATH } from "../../lib/builder/links";
import { deleteCharacter, duplicate, migrateLegacyDraft, type Portfolio, readPortfolio, type SavedCharacter, writeCharacter, writeCharacters } from "../../lib/builder/portfolio";
import { downloadFile } from "./download";
import ImportReview, { formatDate, nameOf } from "./ImportReview";

const STORAGE_ERROR = "Le navigateur a refusé d'enregistrer : son espace est plein ou le stockage est désactivé.";

interface Props {
  /** Ancestry and class names by id. */
  ancestries: Record<string, string>;
  classes: Record<string, string>;
}

const plural = (n: number) => `${n} personnage${n > 1 ? "s" : ""}`;

export default function CharacterList({ ancestries, classes }: Props) {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [incoming, setIncoming] = useState<SavedCharacter[] | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = () => {
    try {
      setPortfolio(readPortfolio(localStorage));
    } catch {
      setPortfolio({ characters: [], unreadable: [] });
      setMessage({ text: "Ce navigateur bloque le stockage : les personnages ne peuvent pas y être gardés.", error: true });
    }
  };

  useEffect(() => {
    try {
      migrateLegacyDraft(localStorage);
    } catch {
      // Blocked or full storage: refresh() reports the first, the old draft stays in place for the second.
    }
    refresh();
    // Changes made in another tab, or in the builder before coming back here with the Back button.
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  if (!portfolio) return <p class="builder-loading">Chargement des personnages…</p>;
  const { characters, unreadable } = portfolio;

  /** Runs a change of the storage, then says what happened. */
  const apply = (change: () => void, done: string) => {
    try {
      change();
      setMessage({ text: done, error: false });
    } catch {
      setMessage({ text: STORAGE_ERROR, error: true });
    }
    refresh();
    // The button used may be gone.
    status.current?.focus();
  };

  const save = (list: SavedCharacter[]) => downloadFile(exportCharacters(list), "application/json", exportFileName(list));
  const remove = (id: string, name: string) => {
    if (window.confirm(`Supprimer « ${name} » de ce navigateur ? Il ne pourra pas être récupéré sans fichier exporté.`)) apply(() => deleteCharacter(localStorage, id), `« ${name} » est supprimé.`);
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setIncoming(null);
    try {
      const result = file.size > MAX_FILE_BYTES ? ({ ok: false, error: "Ce fichier est trop gros pour être une sauvegarde de personnages." } as const) : parseFile(await file.text());
      if (result.ok) {
        setMessage(null);
        setIncoming(result.characters);
      } else setMessage({ text: result.error, error: true });
    } catch {
      setMessage({ text: "Ce fichier n'a pas pu être ouvert.", error: true });
    }
  };
  const store = (list: SavedCharacter[]) => {
    setIncoming(null);
    apply(() => writeCharacters(localStorage, list), `${plural(list.length)} importé${list.length > 1 ? "s" : ""}.`);
  };

  const archetypes = ({ draft }: SavedCharacter) => dedications(draft).map((ded) => `archétype ${classes[ded.rule.classId]?.toLowerCase()}`);
  const summary = (saved: SavedCharacter) => {
    const { draft } = saved;
    return [draft.ancestry && ancestries[draft.ancestry], draft.classId && [classes[draft.classId], ...archetypes(saved)].join(", "), `niveau ${draft.level}`, draft.xp > 0 && `${draft.xp} PX`].filter(Boolean).join(" · ");
  };

  return (
    <div class="portfolio">
      <div class="portfolio-tools">
        <a class="builder-button primary" href={BUILDER_PATH}>
          Nouveau personnage
        </a>
        <a class="builder-button" href={EXAMPLES_PATH}>
          Voir des exemples
        </a>
        <button type="button" class="builder-button" onClick={() => fileInput.current?.click()}>
          Importer un fichier
        </button>
        {characters.length > 0 && (
          <button type="button" class="builder-button" onClick={() => save(characters)}>
            Tout exporter
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Fichier de personnages"
          onChange={(e) => {
            const input = e.currentTarget;
            void openFile(input.files?.[0]);
            // Lets the same file be picked again.
            input.value = "";
          }}
        />
      </div>

      <p ref={status} tabIndex={-1} role="status" class={message ? "builder-note" : "portfolio-status"} data-error={message?.error}>
        {message?.text}
      </p>

      {incoming && <ImportReview incoming={incoming} current={characters} onReplace={() => store(incoming)} onCopy={() => store(asCopies(incoming))} onCancel={() => setIncoming(null)} />}

      {characters.length === 0 && unreadable.length === 0 && <p>Aucun personnage pour l'instant. Créez-en un, ou importez un fichier exporté depuis un autre appareil.</p>}

      <ul class="portfolio-list" aria-label="Personnages">
        {characters.map((c) => (
          <li key={c.id}>
            <h2>
              <a href={`${BUILDER_PATH}?id=${c.id}`}>{nameOf(c)}</a>
            </h2>
            <p>{summary(c)}</p>
            {c.draft.concept && <p class="portfolio-concept">{c.draft.concept}</p>}
            <p class="builder-hint">Modifié le {formatDate(c.updatedAt)}</p>
            <div class="portfolio-actions">
              <button type="button" class="builder-button small" aria-label={`Dupliquer ${nameOf(c)}`} onClick={() => apply(() => writeCharacter(localStorage, duplicate(c)), `« ${nameOf(c)} » est dupliqué.`)}>
                Dupliquer
              </button>
              <button type="button" class="builder-button small" aria-label={`Exporter ${nameOf(c)}`} onClick={() => save([c])}>
                Exporter
              </button>
              <button type="button" class="builder-button small" aria-label={`Supprimer ${nameOf(c)}`} onClick={() => remove(c.id, nameOf(c))}>
                Supprimer
              </button>
            </div>
          </li>
        ))}
        {unreadable.map((id) => (
          <li key={id}>
            <h2>Personnage illisible</h2>
            <p>Son enregistrement est abîmé et ne peut pas être ouvert.</p>
            <div class="portfolio-actions">
              <button type="button" class="builder-button small" onClick={() => remove(id, "Personnage illisible")}>
                Supprimer
              </button>
            </div>
          </li>
        ))}
      </ul>

      <p class="builder-hint">Les personnages restent dans ce navigateur : rien n'est envoyé. Effacer les données du navigateur les supprime, alors exportez-les de temps en temps.</p>
    </div>
  );
}
