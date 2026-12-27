/** Level and experience of the character, with the notice of a level gained. */
import { useId, useState } from "preact/hooks";
import { addExperience, MAX_LEVEL, XP_PER_LEVEL } from "../../lib/builder/levels";

const MAX_GAIN = 20_000;

interface Props {
  level: number;
  xp: number;
  /** False when the data of the next levels could not be loaded. */
  onChange: (next: { level: number; xp: number }) => Promise<boolean>;
  onChoose: () => void;
}

export default function LevelBar({ level, xp, onChange, onChoose }: Props) {
  const id = useId();
  const [gain, setGain] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; up: boolean } | null>(null);

  const apply = async (next: { level: number; xp: number }) => {
    setBusy(true);
    const done = await onChange(next);
    setBusy(false);
    if (!done) setMessage({ text: "Les options des niveaux suivants n'ont pas pu être chargées. Vérifiez votre connexion, puis réessayez.", up: false });
    else if (next.level > level) setMessage({ text: `Niveau ${next.level} atteint ! De nouveaux choix vous attendent.`, up: true });
    else setMessage(null);
    return done;
  };

  const addXp = async (e: SubmitEvent) => {
    e.preventDefault();
    const points = Math.trunc(Number(gain));
    if (!points || Math.abs(points) > MAX_GAIN) return;
    if (await apply(addExperience({ level, xp }, points))) setGain("");
  };

  return (
    <section class="level-bar" aria-label="Niveau et expérience">
      <div class="level-row">
        <label for={`${id}-level`}>Niveau</label>
        <select id={`${id}-level`} value={level} disabled={busy} onChange={(e) => void apply({ level: Number(e.currentTarget.value), xp })}>
          {Array.from({ length: MAX_LEVEL }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <span class="level-xp">
          {xp} / {XP_PER_LEVEL} PX
        </span>
      </div>
      <progress max={XP_PER_LEVEL} value={xp} aria-label="Expérience avant le prochain niveau" />
      <form class="level-row" onSubmit={(e) => void addXp(e)}>
        <label for={`${id}-gain`}>PX gagnés</label>
        <input id={`${id}-gain`} type="number" inputMode="numeric" min={-MAX_GAIN} max={MAX_GAIN} step={1} value={gain} onInput={(e) => setGain(e.currentTarget.value)} />
        <button type="submit" class="builder-button small" disabled={busy}>
          Ajouter
        </button>
      </form>
      <div role="status">
        {message && (
          <p class="builder-note level-message" data-up={message.up}>
            {message.text}{" "}
            {message.up && (
              <button
                type="button"
                class="builder-button small primary"
                onClick={() => {
                  setMessage(null);
                  onChoose();
                }}
              >
                Choisir les améliorations
              </button>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
