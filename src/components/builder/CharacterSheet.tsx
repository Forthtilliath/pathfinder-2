/** The character sheet, redrawn after each choice. The part the current step fills in is outlined. */
import type { ComponentChildren } from "preact";
import { ATTRIBUTE_SHORT, signed } from "../../lib/builder/attributes";
import { formatMetres, formatMoney, RANK_NAMES, type Rated, type Sheet } from "../../lib/builder/sheet";
import type { StepId } from "../../lib/builder/steps";

const Rank = ({ rank }: { rank: Rated["rank"] }) => (
  <span class="sheet-rank" data-rank={rank}>
    <span class="visually-hidden">{RANK_NAMES[rank]}</span>
  </span>
);

const Blank = () => (
  <span class="sheet-blank">
    <span class="visually-hidden">à remplir</span>
  </span>
);

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div class="sheet-field">
      <dt>{label}</dt>
      <dd>{value || <Blank />}</dd>
    </div>
  );
}

const EMBLEMS = {
  heart: "M35 62 C12 46 0 34 0 18 C0 6 9 0 17 0 C25 0 32 5 35 12 C38 5 45 0 53 0 C61 0 70 6 70 18 C70 34 58 46 35 62 Z",
  shield: "M3 5 Q19 8 35 0 Q51 8 67 5 L67 30 Q65 52 35 62 Q5 52 3 30 Z",
};

function Stat({ label, value, note, emblem }: { label: string; value: string | number | null; note?: string; emblem?: keyof typeof EMBLEMS }) {
  return (
    <div class="sheet-stat" data-emblem={emblem}>
      {emblem && (
        <svg viewBox="-2 -2 74 66" aria-hidden="true" focusable="false">
          <path d={EMBLEMS[emblem]} />
        </svg>
      )}
      <dt>{label}</dt>
      <dd>
        <strong>{value ?? <Blank />}</strong>
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

function Part({ title, active, children }: { title: string; active: boolean; children: ComponentChildren }) {
  return (
    <section class="sheet-part" data-active={active}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export default function CharacterSheet({ sheet: s, step }: { sheet: Sheet; step: StepId }) {
  return (
    <div class="sheet">
      <header class="sheet-header" data-active={step === "concept"}>
        <p class="sheet-name">{s.name || "Votre personnage"}</p>
        <p class="sheet-level">Niveau {s.level}</p>
        {s.concept && <p class="sheet-concept">{s.concept}</p>}
      </header>

      <dl class="sheet-identity" data-active={["ancestry", "background", "class"].includes(step)}>
        <Field label="Ascendance" value={s.ancestry} />
        <Field label="Héritage" value={s.heritage} />
        <Field label="Historique" value={s.background} />
        <Field label="Classe" value={s.className} />
      </dl>

      <dl class="sheet-attributes" data-active={step === "attributes"}>
        {s.attributes.map((a) => (
          <div key={a.id} data-key={a.key}>
            <dt>
              <abbr title={a.name}>{ATTRIBUTE_SHORT[a.id]}</abbr>
            </dt>
            <dd>{signed(a.mod)}</dd>
          </div>
        ))}
      </dl>

      <dl class="sheet-stats">
        <Stat label="Points de vie" emblem="heart" value={s.hp} />
        <Stat label="Classe d'armure" emblem="shield" value={s.ac} note={s.shield && `+${s.shield.ac} bouclier levé`} />
        <Stat label="Vitesse" value={s.speed === null ? null : formatMetres(s.speed)} />
        {s.classDc !== null && <Stat label="DD de classe" value={s.classDc} />}
        {s.spellDc !== null && <Stat label="DD des sorts" value={s.spellDc} note={s.spellAttack === null ? undefined : `attaque ${signed(s.spellAttack)}`} />}
      </dl>

      <dl class="sheet-saves">
        {[...(s.perception ? [s.perception] : []), ...s.saves].map((r) => (
          <div key={r.name}>
            <dt>{r.name}</dt>
            <dd>
              {signed(r.total)} <Rank rank={r.rank} />
            </dd>
          </div>
        ))}
      </dl>

      <Part title="Compétences" active={step === "skills"}>
        <ul class="sheet-skills">
          {[...s.skills, ...s.lores].map((k) => (
            <li key={k.name} data-trained={k.rank > 0}>
              <Rank rank={k.rank} />
              <span>{k.name}</span>
              <strong>{signed(k.total)}</strong>
            </li>
          ))}
        </ul>
      </Part>

      <Part title="Frappes" active={step === "equipment"}>
        <ul class="sheet-strikes">
          {s.strikes.map((k) => (
            <li key={k.name}>
              <span>
                {k.name}
                {!k.trained && <small> (non qualifié)</small>}
              </span>
              <strong>{k.attacks.map(signed).join(" / ")}</strong>
              <span class="sheet-damage">{[k.damage, k.range].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
      </Part>

      <Part title="Dons et aptitudes" active={["ancestry", "background", "class", "levels", "extras"].includes(step)}>
        {s.feats.length + s.features.length === 0 ? (
          <Blank />
        ) : (
          <ul class="sheet-list">
            {s.choices.map((c) => (
              <li key={c.title}>
                <strong>{c.title}</strong> : {c.value}
              </li>
            ))}
            {s.feats.map((f) => (
              <li key={f.name + f.source}>
                {f.name} <small>{f.source}</small>
              </li>
            ))}
            {s.features.length > 0 && <li class="sheet-features">{s.features.join(", ")}</li>}
          </ul>
        )}
      </Part>

      {s.spells && (
        <Part title={`Sorts ${s.spells.mode}`} active={step === "spells"}>
          <p>
            <strong>Tours de magie</strong> : {[...s.spells.cantrips, ...s.spells.givenCantrips].join(", ") || <Blank />}
          </p>
          {s.spells.ranks.map((r) => (
            <p key={r.rank}>
              <strong>Rang {r.rank}</strong>
              {r.slots > 0 && ` (${r.slots} par jour)`} : {[...r.names, ...r.given].join(", ") || <Blank />}
            </p>
          ))}
        </Part>
      )}

      {s.archetypeSpells.map((a) => (
        <Part key={a.name} title={`Sorts ${a.mode} (${a.name.toLowerCase()})`} active={step === "spells"}>
          <p>
            DD {a.dc}, attaque {signed(a.attack)}
          </p>
          <p>
            <strong>Tours de magie</strong> : {a.cantrips.join(", ") || <Blank />}
          </p>
          {a.ranks.map((r) => (
            <p key={r.rank}>
              <strong>Rang {r.rank}</strong> ({r.slots} par jour) : {r.names.join(", ") || <Blank />}
            </p>
          ))}
        </Part>
      ))}

      <Part title="Équipement" active={step === "equipment"}>
        {s.equipment.length ? <p>{s.equipment.map((e) => (e.quantity > 1 ? `${e.name} × ${e.quantity}` : e.name)).join(", ")}</p> : <Blank />}
        <p class="sheet-money">
          Encombrement {s.bulk} · Argent {formatMoney(s.money)}
        </p>
      </Part>
    </div>
  );
}
