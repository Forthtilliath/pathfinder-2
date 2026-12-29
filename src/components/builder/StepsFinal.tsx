/** The last three steps: extra feats, details, then the summary. */
import { useMemo } from "preact/hooks";
import { dedications, isOwnDedication } from "../../lib/builder/dedications";
import { MAX_BONUS_FEATS, TEXT_LIMITS } from "../../lib/builder/draft";
import { extraFeatLimit, givenFeats, openFeats, pick } from "../../lib/builder/rules";
import { buildSheet } from "../../lib/builder/sheet";
import { progress, type StepId } from "../../lib/builder/steps";
import type { StepProps } from "./context";
import DedicationChoices from "./DedicationChoices";
import { ChoiceRow, DeityField, TextField } from "./fields";
import OptionPicker from "./OptionPicker";
import Progression from "./Progression";

const BONUS = Array.from({ length: MAX_BONUS_FEATS + 1 }, (_, n) => ({ value: String(n), label: n ? String(n) : "Aucun" }));
const feats = (n: number) => `${n} don${n > 1 ? "s" : ""}`;

export function ExtrasStep({ draft, data, ix, update }: StepProps) {
  const given = givenFeats(draft, ix);
  const open = openFeats(draft, ix);
  const limit = extraFeatLimit(draft, ix);
  const options = useMemo(() => {
    const known = new Set(given.map((f) => f.id));
    return data.feats.filter((f) => f.level <= draft.level && !isOwnDedication(f.id, draft.classId) && (!known.has(f.id) || f.repeatable));
  }, [data, draft.level, draft.heritage, draft.classId, draft.choices]);
  return (
    <>
      <section>
        <h3>Reçus grâce à vos choix</h3>
        {given.length || open.length ? (
          <ul class="done-list">
            {given.map((f) => (
              <li key={f.id} data-done="true">
                <span>
                  <strong>{f.name}</strong>, donné par « {f.source} ». Déjà sur la feuille.
                </span>
              </li>
            ))}
            {open.map((o) => (
              <li key={o.source} data-done={draft.extraFeats.length >= limit}>
                <span>
                  <strong>{feats(o.count)} au choix</strong> grâce à « {o.source} ». Prenez-{o.count > 1 ? "les" : "le"} dans la liste ci-dessous, sa fiche dit lequel.
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p class="builder-hint">Vos choix n'offrent aucun don de plus.</p>
        )}
      </section>
      <ChoiceRow
        legend="Votre MJ vous accorde-t-il d'autres dons ?"
        options={BONUS}
        value={draft.bonusFeats === null ? null : String(draft.bonusFeats)}
        onChange={(v) => update({ bonusFeats: v === null ? null : Number(v) })}
      />
      {(limit > 0 || draft.extraFeats.length > 0) && (
        <OptionPicker title="Dons à choisir" hint="Vérifiez les prérequis indiqués : ils ne sont pas contrôlés." options={options} selected={draft.extraFeats} max={limit} multiple onChange={(extraFeats) => update({ extraFeats })} />
      )}
      {dedications(draft)
        .filter((ded) => ded.level === null)
        .map((ded) => (
          <DedicationChoices key={ded.id} ded={ded} draft={draft} data={data} ix={ix} update={update} />
        ))}
    </>
  );
}

export function DetailsStep({ draft, data, ix, update }: StepProps) {
  const cls = pick(ix.classes, draft.classId);
  const intelligence = buildSheet(draft, ix).attributes.find((a) => a.id === "int")?.mod ?? 0;
  return (
    <div class="builder-fields">
      <TextField
        label="Langues"
        placeholder="Commun, nain…"
        hint={`Celles de votre ascendance${intelligence > 0 ? `, plus ${intelligence} au choix grâce à votre Intelligence` : ""}.`}
        value={draft.languages}
        max={TEXT_LIMITS.languages}
        onInput={(languages) => update({ languages })}
      />
      {!cls?.needsDeity && <DeityField draft={draft} data={data} update={update} />}
      <TextField label="Apparence et personnalité" multiline value={draft.appearance} max={TEXT_LIMITS.appearance} onInput={(appearance) => update({ appearance })} />
      <TextField label="Notes" multiline value={draft.notes} max={TEXT_LIMITS.notes} onInput={(notes) => update({ notes })} />
    </div>
  );
}

export function FinishStep({ draft, ix, update, goTo, saved, actions }: StepProps & { goTo: (step: StepId) => void; saved: boolean; actions: preact.ComponentChildren }) {
  const steps = progress(draft, ix);
  const left = steps.filter((s) => s.missing.length).length;
  return (
    <>
      <p class="builder-note" data-complete={left === 0}>
        {left === 0 ? (
          <>
            <strong>Votre personnage est complet !</strong> Il est prêt à jouer.
          </>
        ) : (
          <>
            <strong>
              {steps.length - left} étapes terminées sur {steps.length}.
            </strong>{" "}
            Vous pouvez quand même télécharger la feuille et la compléter au crayon.
          </>
        )}
      </p>
      <ul class="done-list">
        {steps.map(({ step, missing }) => (
          <li key={step.id} data-done={missing.length === 0}>
            <span>
              <button type="button" onClick={() => goTo(step.id)}>
                {step.label}
              </button>
              <span class="visually-hidden"> : {missing.length ? "à terminer" : "terminée"}</span>
              {missing.length > 0 && <small>{missing.join(" ")}</small>}
            </span>
          </li>
        ))}
      </ul>
      {saved && (
        <p class="builder-note builder-kept">
          <strong>Votre personnage est enregistré.</strong> Vous pouvez fermer la page : vous le retrouverez dans « Mes personnages », sur ce navigateur. Pour l'ouvrir sur un autre appareil, gardez une copie en fichier.
        </p>
      )}
      {actions}
      <Progression draft={draft} ix={ix} update={update} />
    </>
  );
}
