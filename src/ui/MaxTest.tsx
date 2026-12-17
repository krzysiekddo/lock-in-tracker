import { useState } from "react";
import { EXERCISES, type ExId, type MaxResult } from "../lib/types";
import { Stepper } from "./common";

const HOW: Record<ExId, string> = {
  pushups: "Pełny zakres: klatka prawie przy ziemi, łokcie wyprostowane na górze, ciało w jednej linii.",
  pullups: "Z pełnego zwisu, broda nad drążek. Bez bujania i kipowania.",
  squats: "Biodra co najmniej do linii kolan, pięty na ziemi, pełny wyprost na górze.",
};

/**
 * One set to failure per exercise, clean reps only. Used for the starting test and every
 * re-test; `loads` carries over the backpack weight from the previous test.
 */
export function MaxTestForm({
  previous,
  submitLabel,
  onSave,
}: {
  previous?: Record<ExId, MaxResult>;
  submitLabel: string;
  onSave: (results: Record<ExId, MaxResult>) => void;
}) {
  const [res, setRes] = useState<Record<ExId, MaxResult>>(
    () =>
      Object.fromEntries(EXERCISES.map((e) => [e.id, { reps: 0, kg: previous?.[e.id]?.kg ?? 0 }])) as Record<ExId, MaxResult>,
  );
  const [loaded, setLoaded] = useState<Record<ExId, boolean>>(
    () => Object.fromEntries(EXERCISES.map((e) => [e.id, (previous?.[e.id]?.kg ?? 0) > 0])) as Record<ExId, boolean>,
  );
  const set = (ex: ExId, patch: Partial<MaxResult>) => setRes((r) => ({ ...r, [ex]: { ...r[ex], ...patch } }));
  const ok = EXERCISES.every((e) => res[e.id].reps > 0);

  return (
    <div className="form">
      <div className="note">
        <strong>Jak zrobić test</strong>
        <ul>
          <li>Rozgrzej się 5–10 minut.</li>
          <li>Każde ćwiczenie: jedna seria do upadku, liczysz tylko czyste powtórzenia.</li>
          <li>Między ćwiczeniami odpocznij 3–5 minut.</li>
        </ul>
      </div>

      {EXERCISES.map((e) => (
        <section key={e.id} className="card test-ex">
          <div className="test-head">
            <h3>{e.name}</h3>
            {previous && <span className="muted small">ostatnio {previous[e.id].reps}{previous[e.id].kg ? ` (+${previous[e.id].kg} kg)` : ""}</span>}
          </div>
          <p className="muted small">{HOW[e.id]}</p>
          <Stepper label={`${e.name}: powtórzenia`} value={res[e.id].reps} onChange={(reps) => set(e.id, { reps })} unit="powt." max={500} />
          <label className="check">
            <input
              type="checkbox"
              checked={loaded[e.id]}
              onChange={(ev) => {
                setLoaded((l) => ({ ...l, [e.id]: ev.target.checked }));
                if (!ev.target.checked) set(e.id, { kg: 0 });
              }}
            />
            <span>Z obciążeniem w plecaku</span>
          </label>
          {loaded[e.id] && (
            <Stepper label={`${e.name}: obciążenie`} value={res[e.id].kg} onChange={(kg) => set(e.id, { kg })} step={2.5} unit="kg" max={100} decimal />
          )}
        </section>
      ))}

      <button className="primary" disabled={!ok} onClick={() => onSave(res)}>
        {submitLabel}
      </button>
      {!ok && <p className="muted small center">Wpisz wynik dla każdego ćwiczenia (co najmniej 1 powtórzenie).</p>}
    </div>
  );
}
