import { suggestPlan } from "../lib/challenge";
import { EXERCISES, type ExId, type ExPlan, type MaxResult } from "../lib/types";
import { Stepper } from "./common";

/** Sets × reps and backpack load for each exercise, with a hint from the latest max. */
export function PlanEditor({
  plan,
  maxes,
  onChange,
}: {
  plan: Record<ExId, ExPlan>;
  maxes?: Record<ExId, MaxResult>;
  onChange: (plan: Record<ExId, ExPlan>) => void;
}) {
  const set = (ex: ExId, patch: Partial<ExPlan>) => onChange({ ...plan, [ex]: { ...plan[ex], ...patch } });

  return (
    <div className="plan-list">
      {EXERCISES.map((e) => {
        const p = plan[e.id];
        const max = maxes?.[e.id];
        const hint = max ? suggestPlan(max, e.id) : null;
        const pct = max && max.reps ? Math.round((p.reps / max.reps) * 100) : null;
        return (
          <section key={e.id} className="card plan-ex">
            <div className="plan-head">
              <h3>{e.name}</h3>
              <span className="plan-sum">
                {p.sets} × {p.reps}
                {p.kg > 0 && <small> · +{String(p.kg).replace(".", ",")} kg</small>}
              </span>
            </div>
            <div className="plan-grid">
              <label>
                <span className="muted small">Serie</span>
                <Stepper label={`${e.name}: serie`} value={p.sets} onChange={(sets) => set(e.id, { sets })} min={1} max={20} />
              </label>
              <label>
                <span className="muted small">Powtórzenia w serii</span>
                <Stepper label={`${e.name}: powtórzenia`} value={p.reps} onChange={(reps) => set(e.id, { reps })} min={1} max={300} />
              </label>
              <label>
                <span className="muted small">Obciążenie w plecaku</span>
                <Stepper label={`${e.name}: obciążenie`} value={p.kg} onChange={(kg) => set(e.id, { kg })} step={2.5} max={100} unit="kg" decimal />
              </label>
            </div>
            {max && hint && (
              <p className="muted small">
                Max: {max.reps}
                {max.kg ? ` (+${max.kg} kg)` : ""} · seria to {pct}% maksa ·{" "}
                {hint.sets !== p.sets || hint.reps !== p.reps ? (
                  <button className="link inline-link" onClick={() => set(e.id, { sets: hint.sets, reps: hint.reps })}>
                    podpowiedź: {hint.sets} × {hint.reps}
                  </button>
                ) : (
                  "zgodnie z podpowiedzią"
                )}
              </p>
            )}
            <p className="muted small">Razem {p.sets * p.reps} powtórzeń dziennie.</p>
          </section>
        );
      })}
    </div>
  );
}
