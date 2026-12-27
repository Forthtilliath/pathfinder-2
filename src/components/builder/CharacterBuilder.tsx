import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { emptyDraft, parseDraft } from "../../lib/builder/draft";
import { indexData, reconcile } from "../../lib/builder/rules";
import { buildSheet, type Sheet } from "../../lib/builder/sheet";
import { stepIssues, type StepId, visibleSteps } from "../../lib/builder/steps";
import type { BuilderData, Draft } from "../../lib/builder/types";
import CharacterSheet from "./CharacterSheet";
import type { StepProps } from "./context";
import { EquipmentStep, FinishStep } from "./StepsEnd";
import { AttributesStep, SkillsStep, SpellsStep } from "./StepsNumbers";
import { AncestryStep, BackgroundStep, ClassStep, ConceptStep } from "./StepsOrigin";

const STORAGE_KEY = "pf2-personnage";
const DATA_URL = "/createur/donnees.json";

/** Saved draft of this browser; `rejected` when something is stored but not usable. */
function readSaved(): { draft: Draft; rejected: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { draft: emptyDraft(), rejected: false };
    const draft = parseDraft(JSON.parse(raw));
    return { draft: draft ?? emptyDraft(), rejected: draft === null };
  } catch {
    return { draft: emptyDraft(), rejected: true };
  }
}

async function downloadPdf(sheet: Sheet) {
  const { createPdf, pdfFileName } = await import("../../lib/builder/pdf");
  const url = URL.createObjectURL(new Blob([await createPdf(sheet)], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = pdfFileName(sheet);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function CharacterBuilder() {
  const [data, setData] = useState<BuilderData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch(DATA_URL)
      .then((r) => (r.ok ? (r.json() as Promise<BuilderData>) : Promise.reject(new Error(r.statusText))))
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p class="builder-note">Les options n'ont pas pu être chargées. Vérifiez votre connexion, puis rechargez la page.</p>;
  if (!data) return <p class="builder-loading">Chargement des options…</p>;
  return <Builder data={data} />;
}

function Builder({ data }: { data: BuilderData }) {
  const ix = useMemo(() => indexData(data), [data]);
  const saved = useMemo(readSaved, []);
  const [draft, setDraft] = useState<Draft>(() => reconcile(saved.draft, ix));
  const [stepId, setStepId] = useState<StepId>("concept");
  const [view, setView] = useState<"steps" | "sheet">("steps");
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "failed">("idle");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Private browsing or full storage: the builder still works, without the saved draft.
    }
  }, [draft]);

  useEffect(() => {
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
  const update = (changes: Partial<Draft>) => setDraft((d) => reconcile({ ...d, ...changes }, ix));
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
  const restart = () => {
    if (!window.confirm("Effacer ce personnage et recommencer ?")) return;
    setDraft(emptyDraft());
    goTo("concept");
  };

  const props: StepProps = { draft, data, ix, update };
  const panels: Record<StepId, () => preact.JSX.Element | null> = {
    concept: () => <ConceptStep {...props} />,
    ancestry: () => <AncestryStep {...props} />,
    background: () => <BackgroundStep {...props} />,
    class: () => <ClassStep {...props} />,
    attributes: () => <AttributesStep {...props} />,
    skills: () => <SkillsStep {...props} />,
    spells: () => <SpellsStep {...props} />,
    equipment: () => <EquipmentStep {...props} />,
    finish: () => <FinishStep {...props} goTo={goTo} />,
  };

  return (
    <div class="builder" data-view={view}>
      {saved.rejected && <p class="builder-note">Le personnage enregistré dans ce navigateur était illisible : il a été écarté et vous repartez d'une feuille vierge.</p>}
      <nav class="builder-steps" aria-label="Étapes de création">
        <ol>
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
            <button type="button" class="builder-button" onClick={restart}>
              Recommencer
            </button>
          </div>
          {pdfState === "failed" && (
            <p class="builder-note" role="alert">
              Le PDF n'a pas pu être créé. Réessayez.
            </p>
          )}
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
