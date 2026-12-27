/** First steps: idea, ancestry, background, class. */
import { TEXT_LIMITS } from "../../lib/builder/draft";
import { ancestryFeatIds, pick } from "../../lib/builder/rules";
import { CLASS_NOTES } from "../../lib/builder/class-rules";
import type { StepProps } from "./context";
import { DeityField, TextField } from "./fields";
import OptionPicker from "./OptionPicker";

const one = (id: string | null) => (id ? [id] : []);

export function ConceptStep({ draft, update }: StepProps) {
  return (
    <div class="builder-fields">
      <TextField label="Nom du personnage" value={draft.name} max={TEXT_LIMITS.name} onInput={(name) => update({ name })} />
      <TextField
        label="Son idée en une phrase"
        placeholder="Une ancienne contrebandière qui veut racheter ses fautes"
        value={draft.concept}
        max={TEXT_LIMITS.concept}
        onInput={(concept) => update({ concept })}
      />
      <TextField label="Votre nom (facultatif)" value={draft.player} max={TEXT_LIMITS.player} onInput={(player) => update({ player })} />
    </div>
  );
}

export function AncestryStep({ draft, data, ix, update }: StepProps) {
  const heritages = data.heritages.filter((h) => !h.ancestry || h.ancestry === draft.ancestry);
  const feats = ancestryFeatIds(draft, ix).flatMap((id) => ix.feats.get(id) ?? []).filter((f) => f.level === 1);
  return (
    <>
      <OptionPicker title="Ascendance" options={data.ancestries} selected={one(draft.ancestry)} onChange={([ancestry]) => update({ ancestry })} />
      {draft.ancestry && (
        <>
          <OptionPicker
            key={`heritage-${draft.ancestry}`}
            title="Héritage"
            hint="Une variante de votre ascendance, ou un héritage polyvalent ouvert à toutes."
            options={[...heritages].sort((a, b) => Number(!a.ancestry) - Number(!b.ancestry))}
            selected={one(draft.heritage)}
            onChange={([heritage]) => update({ heritage })}
          />
          <OptionPicker
            key={`feat-${draft.ancestry}`}
            title="Don ancestral"
            options={feats}
            selected={one(draft.ancestryFeat)}
            onChange={([ancestryFeat]) => update({ ancestryFeat })}
          />
        </>
      )}
    </>
  );
}

export function BackgroundStep({ draft, data, ix, update }: StepProps) {
  const background = pick(ix.backgrounds, draft.background);
  const feat = pick(ix.feats, background?.feat ?? null);
  return (
    <>
      <OptionPicker title="Historique" options={data.backgrounds} selected={one(draft.background)} onChange={([id]) => update({ background: id })} />
      {background && (
        <dl class="builder-grants">
          <div>
            <dt>Connaissance</dt>
            <dd>{background.lore ?? "À choisir : voir la fiche de l'historique"}</dd>
          </div>
          <div>
            <dt>Don offert</dt>
            <dd>{feat?.name ?? "À choisir ou aucun : voir la fiche de l'historique"}</dd>
          </div>
        </dl>
      )}
    </>
  );
}

export function ClassStep({ draft, data, ix, update }: StepProps) {
  const cls = pick(ix.classes, draft.classId);
  return (
    <>
      <OptionPicker title="Classe" options={data.classes} selected={one(draft.classId)} onChange={([classId]) => update({ classId })} />
      {cls && (
        <>
          {cls.groups.map((g) => (
            <OptionPicker
              key={`${cls.id}-${g.id}`}
              title={g.title}
              options={g.options}
              max={g.pick}
              selected={draft.choices[g.id] ?? []}
              onChange={(ids) => update({ choices: { ...draft.choices, [g.id]: ids } })}
            />
          ))}
          {cls.needsDeity && <DeityField draft={draft} data={data} update={update} hint="Votre divinité vous donne une compétence et des interdits." />}
          {cls.hasClassFeat ? (
            <OptionPicker
              key={`${cls.id}-feat`}
              title="Don de classe"
              options={cls.feats.flatMap((id) => ix.feats.get(id) ?? []).filter((f) => f.level === 1)}
              selected={one(draft.classFeat)}
              onChange={([classFeat]) => update({ classFeat })}
            />
          ) : (
            <p class="builder-hint">Cette classe ne choisit pas de don de classe au niveau 1. Si l'une de vos options en offre un, il apparaît à l'étape « Dons en plus ».</p>
          )}
          {CLASS_NOTES[cls.id] && (
            <TextField
              label={CLASS_NOTES[cls.id]}
              value={draft.classNotes}
              max={TEXT_LIMITS.classNotes}
              multiline
              hint="Ces choix se notent à la main : consultez les aptitudes de la classe ci-dessous."
              onInput={(classNotes) => update({ classNotes })}
            />
          )}
          <section class="builder-features">
            <h3>Ce que la classe vous donne au niveau 1</h3>
            <ul>
              {cls.features.map((f) => (
                <li key={f.name}>
                  <a href={`/${f.path}/`} data-preview={f.path} target="_blank" rel="noopener">
                    {f.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
