/** The levels of a character, to unfold: those reached, then those to come. */
import type { ComponentChildren } from "preact";
import { MAX_LEVEL } from "../../lib/builder/levels";
import type { LevelStep } from "../../lib/builder/progression";

function LevelContent({ step }: { step: LevelStep }) {
  return (
    <ul class="level-gains">
      {step.gains.length > 0 && <li>{step.gains.join(" · ")}</li>}
      {step.features.length > 0 && (
        <li>
          <strong>Aptitudes</strong> :{" "}
          {step.features.map((f, i) => (
            <span key={f.name}>
              {i > 0 && ", "}
              {f.path ? (
                <a href={`/${f.path}/`} data-preview={f.path} target="_blank" rel="noopener">
                  {f.name}
                </a>
              ) : (
                f.name
              )}
            </span>
          ))}
        </li>
      )}
      {step.entries.map((e) => (
        <li key={e.title}>
          <strong>{e.title}</strong> : {e.names.join(", ")}
          {e.missing > 0 && (
            <em>
              {e.names.length > 0 && ", "}
              {e.missing} à choisir
            </em>
          )}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  steps: LevelStep[];
  level: number;
  /** Unfolds every level reached, not only the last one. */
  openAll?: boolean;
  /** Added under each level reached. */
  note?: (level: number) => ComponentChildren;
}

export default function LevelHistory({ steps, level, openAll, note }: Props) {
  const row = (step: LevelStep) => (
    <details key={step.level} class="level-step" open={step.level === level || (openAll && step.level < level)}>
      <summary>
        Niveau {step.level}
        <small>{step.features.map((f) => f.name).join(", ")}</small>
      </summary>
      <LevelContent step={step} />
      {step.level <= level && note?.(step.level)}
    </details>
  );
  return (
    <>
      {steps.slice(0, level).map(row)}
      {level < MAX_LEVEL && (
        <details class="level-step">
          <summary>
            Et ensuite ?<small>Ce que donneront les prochains niveaux</small>
          </summary>
          {steps.slice(level).map(row)}
        </details>
      )}
    </>
  );
}
