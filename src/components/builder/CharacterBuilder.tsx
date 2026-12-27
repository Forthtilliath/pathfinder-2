import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { emptyDraft } from "../../lib/builder/draft";
import { isCharacterId, migrateLegacyDraft, newId, readCharacter, writeCharacter } from "../../lib/builder/portfolio";
import { indexData, reconcile, withLevels } from "../../lib/builder/rules";
import { buildSheet, type Sheet } from "../../lib/builder/sheet";
import { stepIssues, type StepId, visibleSteps } from "../../lib/builder/steps";
import type { BuilderData, Draft, LevelData } from "../../lib/builder/types";
import CharacterSheet from "./CharacterSheet";
import type { StepProps } from "./context";
import { downloadFile } from "./download";
import LevelBar from "./LevelBar";
import { LevelsStep } from "./StepLevels";
import { EquipmentStep, FinishStep } from "./StepsEnd";
import { AttributesStep, SkillsStep, SpellsStep } from "./StepsNumbers";
import { AncestryStep, BackgroundStep, ClassStep, ConceptStep } from "./StepsOrigin";

const DATA_URL = "/createur/donnees.json";
const LEVELS_URL = "/createur/niveaux.json";
/** A stalled connection ends with a message, not an endless wait. */
const LOAD_TIMEOUT = 30_000;

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(LOAD_TIMEOUT) });
  if (!response.ok) throw new Error(response.statusText);
  return response.json() as Promise<T>;
};

/** Level data is needed as soon as a draft holds choices made above level 1: without it they would look invalid. */
const usesLevels = (d: Draft) => d.level > 1 || Object.keys(d.levels).length > 0;

interface Opened {
  id: string;
  draft: Draft;
  /** Why the requested character could not be opened. */
  notice?: string;
}

/** The character named in the address (?id=…), or a new one. */
function openCharacter(): Opened {
  const blank = (notice?: string): Opened => ({ id: newId(), draft: emptyDraft(), notice });
  const id = new URLSearchParams(location.search).get("id");
  try {
    migrateLegacyDraft(localStorage);
    if (id === null) return blank();
    const saved = isCharacterId(id) ? readCharacter(localStorage, id) : null;
    if (saved === null) return blank("Ce personnage n'est pas dans ce navigateur : vous partez d'une feuille vierge.");
    if (saved === "unreadable") return blank("L'enregistrement de ce personnage est illisible : vous partez d'une feuille vierge.");
    return { id, draft: saved.draft };
  } catch {
    return blank();
  }
}

async function downloadPdf(sheet: Sheet) {
  const { createPdf, pdfFileName } = await import("../../lib/builder/pdf");
  downloadFile(await createPdf(sheet), "application/pdf", pdfFileName(sheet));
}

export default function CharacterBuilder() {
  const [data, setData] = useState<BuilderData | null>(null);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const complete = useRef(false);

  const load = () => {
    setFailed(false);
    const character = openCharacter();
    setOpened(character);
    complete.current = usesLevels(character.draft);
    Promise.all([fetchJson<BuilderData>(DATA_URL), complete.current ? fetchJson<LevelData>(LEVELS_URL) : null])
      .then(([base, more]) => setData(more ? withLevels(base, more) : base))
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  /** Loads the data of the levels above 1, once. */
  const loadLevels = async () => {
    if (complete.current) return true;
    try {
      const more = await fetchJson<LevelData>(LEVELS_URL);
      complete.current = true;
      setData((d) => d && withLevels(d, more));
      return true;
    } catch {
      return false;
    }
  };

  if (failed)
    return (
      <div class="builder-note" role="alert">
        <p>Les options n'ont pas pu être chargées. Vérifiez votre connexion.</p>
        <button type="button" class="builder-button" onClick={load}>
          Réessayer
        </button>
      </div>
    );
  if (!data || !opened)
    return (
      <div class="builder-loading">
        <p>Chargement des options…</p>
        <p class="builder-slow">C'est plus long que prévu. Si rien ne s'affiche, rechargez la page.</p>
      </div>
    );
  return <Builder data={data} opened={opened} loadLevels={loadLevels} />;
}

function Builder({ data, opened, loadLevels }: { data: BuilderData; opened: Opened; loadLevels: () => Promise<boolean> }) {
  const ix = useMemo(() => indexData(data), [data]);
  const [draft, setDraft] = useState<Draft>(() => reconcile(opened.draft, ix));
  const [stepId, setStepId] = useState<StepId>("concept");
  const [view, setView] = useState<"steps" | "sheet">("steps");
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "failed">("idle");
  const heading = useRef<HTMLHeadingElement>(null);
  const stepList = useRef<HTMLOListElement>(null);
  const moved = useRef(false);
  const changed = useRef(false);
  const [unsaved, setUnsaved] = useState(false);

  useEffect(() => {
    // Opening a character is not a change: nothing is stored until the player does something.
    if (!changed.current) return;
    try {
      writeCharacter(localStorage, { id: opened.id, updatedAt: new Date().toISOString(), draft });
      const address = `?id=${opened.id}`;
      if (location.search !== address) history.replaceState(history.state, "", address);
      setUnsaved(false);
    } catch {
      // Private browsing or full storage: the builder still works, and says that nothing is kept.
      setUnsaved(true);
    }
  }, [draft]);

  useEffect(() => {
    // On a phone the steps scroll sideways: the open one stays in view.
    const item = stepList.current?.querySelector<HTMLElement>("[aria-current]")?.parentElement;
    if (item) stepList.current?.scrollTo({ left: item.offsetLeft - (stepList.current.clientWidth - item.offsetWidth) / 2 });
    if (moved.current) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    }
    moved.current = true;
  }, [stepId]);

  const steps = visibleSteps(draft, ix);
  const index = Math.max(
    0,
    steps.findIndex((s) => s.id === stepId),
  );
  const step = steps[index];
  const sheet = useMemo(() => buildSheet(draft, ix), [draft, ix]);
  const issues = stepIssues(step.id, draft, ix);
  const update = (changes: Partial<Draft>) => {
    changed.current = true;
    setDraft((d) => reconcile({ ...d, ...changes }, ix));
  };
  const goTo = (id: StepId) => {
    setView("steps");
    setStepId(id);
  };

  const savePdf = async () => {
    setPdfState("busy");
    try {
      await downloadPdf(sheet);
      setPdfState("idle");
    } catch {
      setPdfState("failed");
    }
  };

  const props: StepProps = { draft, data, ix, update };
  const panels: Record<StepId, () => preact.JSX.Element | null> = {
    concept: () => <ConceptStep {...props} />,
    ancestry: () => <AncestryStep {...props} />,
    background: () => <BackgroundStep {...props} />,
    class: () => <ClassStep {...props} />,
    attributes: () => <AttributesStep {...props} />,
    skills: () => <SkillsStep {...props} />,
    levels: () => <LevelsStep {...props} />,
    spells: () => <SpellsStep {...props} />,
    equipment: () => <EquipmentStep {...props} />,
    finish: () => <FinishStep {...props} goTo={goTo} />,
  };

  return (
    <div class="builder" data-view={view}>
      <p class="builder-links">
        <a href="/mes-personnages/">Mes personnages</a>
      </p>
      {opened.notice && <p class="builder-note">{opened.notice}</p>}
      {unsaved && (
        <p class="builder-note" role="alert">
          Le navigateur refuse d'enregistrer ce personnage : téléchargez son PDF avant de quitter la page.
        </p>
      )}
      <nav class="builder-steps" aria-label="Étapes de création">
        <ol ref={stepList}>
          {steps.map((s, i) => {
            const done = s.id !== "finish" && stepIssues(s.id, draft, ix).length === 0;
            return (
              <li key={s.id}>
                <button type="button" aria-current={s.id === step.id ? "step" : undefined} data-done={done} onClick={() => goTo(s.id)}>
                  <span class="step-number" aria-hidden="true">
                    {done ? "✓" : i + 1}
                  </span>
                  {s.label}
                  {done && <span class="visually-hidden"> (terminée)</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div class="builder-body">
        <section class="builder-panel" aria-labelledby="step-title">
          <h2 id="step-title" ref={heading} tabIndex={-1}>
            {step.title}
          </h2>
          <p class="builder-intro">{step.intro}</p>
          {panels[step.id]()}
          <div class="builder-nav">
            {step.id !== "finish" && (
              <p class="builder-issues" aria-live="polite">
                {issues.length ? issues.join(" ") : "Étape terminée."}
              </p>
            )}
            <div class="builder-nav-buttons">
              {index > 0 && (
                <button type="button" class="builder-button" onClick={() => goTo(steps[index - 1].id)}>
                  Précédent
                </button>
              )}
              {index < steps.length - 1 && (
                <button type="button" class="builder-button primary" onClick={() => goTo(steps[index + 1].id)}>
                  Suivant : {steps[index + 1].label.toLowerCase()}
                </button>
              )}
            </div>
          </div>
        </section>

        <aside class="builder-sheet" aria-label="Feuille de personnage">
          <div class="builder-sheet-tools">
            <button type="button" class="builder-button primary" disabled={pdfState === "busy"} onClick={savePdf}>
              {pdfState === "busy" ? "Création du PDF…" : "Télécharger le PDF"}
            </button>
            <a class="builder-button" href="/creer-un-personnage/">
              Nouveau personnage
            </a>
          </div>
          {pdfState === "failed" && (
            <p class="builder-note" role="alert">
              Le PDF n'a pas pu être créé. Réessayez.
            </p>
          )}
          <LevelBar
            level={draft.level}
            xp={draft.xp}
            onChange={async (next) => {
              if (next.level > 1 && !(await loadLevels())) return false;
              update(next);
              return true;
            }}
            onChoose={() => goTo("levels")}
          />
          <CharacterSheet sheet={sheet} step={step.id} />
          <p class="builder-hint">Enregistré dans ce navigateur seulement : rien n'est envoyé. Les bonus conditionnels des dons et héritages ne sont pas calculés.</p>
        </aside>
      </div>

      <button type="button" class="builder-switch builder-button primary" onClick={() => setView(view === "steps" ? "sheet" : "steps")}>
        {view === "steps" ? "Voir la feuille" : "Revenir aux étapes"}
      </button>
    </div>
  );
}
