import { useEffect, useState } from "react";
import { addDays, formatLong, relativeLabel } from "../lib/dates";
import { daySets, dayNo, exDone, formatKg, inChallenge, repsDone, setsFromPlan, testDue } from "../lib/challenge";
import { EXERCISES, type DayLog, type ExId, type SetLog } from "../lib/types";
import { Icon, numText, parseNum, SettingsButton, Tick, useApp } from "./common";
import { primeSound } from "./RestTimer";
import { StreakBadge, StreakCard } from "./Streak";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Today() {
  const { challenge: c, byDate, today, selected, select, openTest } = useApp();
  const n = dayNo(c, selected);
  const inside = inChallenge(c, selected);
  const log = byDate.get(selected);
  const due = selected === today ? testDue(c, selected) : null;
  const doneCount = EXERCISES.filter((e) => exDone(daySets(c, log, e.id))).length;
  const allDone = inside && doneCount === EXERCISES.length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">
            {relativeLabel(selected, today)} · {cap(formatLong(selected))}
          </p>
          <h1>
            {inside ? (
              <>
                Dzień {n} <span className="of">/ {c.length}</span>
              </>
            ) : n < 1 ? (
              "Przed startem"
            ) : (
              "Po wyzwaniu"
            )}
          </h1>
        </div>
        <div className="head-actions">
          <StreakBadge />
          <SettingsButton />
        </div>
      </header>

      {selected === today && inside && <StreakCard />}

      <div className="day-nav">
        <button className="icon-btn" onClick={() => select(addDays(selected, -1))} disabled={n <= 1} aria-label="Poprzedni dzień">
          <Icon name="back" size={18} />
        </button>
        <div className="progress" aria-label={`Postęp wyzwania: dzień ${Math.min(Math.max(n, 0), c.length)} z ${c.length}`}>
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, (Math.min(n, c.length) / c.length) * 100))}%` }} />
        </div>
        <button className="icon-btn" onClick={() => select(addDays(selected, 1))} disabled={n >= c.length} aria-label="Następny dzień">
          <Icon name="chevron" size={18} />
        </button>
      </div>
      {selected !== today && (
        <button className="link today-link" onClick={() => select(today)}>
          Wróć do dziś
        </button>
      )}

      {due && (
        <section className="card test-due">
          <Icon name="trophy" size={26} />
          <div>
            <h2>{due === c.length ? "Finałowy test maxów" : `Dzień ${due} — test maxów`}</h2>
            <p className="small">
              {due === c.length
                ? "Ostatni dzień wyzwania. Sprawdź, ile dało 100 dni."
                : "Sprawdź, ile urosło. Zrób test zamiast treningu albo przed nim, po porządnej rozgrzewce."}
            </p>
          </div>
          <button className="primary" onClick={openTest}>
            Zrób test
          </button>
        </section>
      )}

      {!inside ? (
        <div className="card rest-card">
          <h2>{n < 1 ? "Wyzwanie jeszcze się nie zaczęło" : "100 dni za Tobą 🏆"}</h2>
          <p className="muted">
            {n < 1 ? "Wróć do dnia 1." : "Zobacz wyniki w zakładce Postęp albo zacznij nowe wyzwanie w ustawieniach."}
          </p>
        </div>
      ) : (
        <>
          <p className="day-progress">
            <strong>
              {doneCount}/{EXERCISES.length}
            </strong>{" "}
            {allDone ? `Dzień ${n} zaliczony 💪` : "ćwiczeń zrobionych"}
          </p>
          {EXERCISES.map((e) => (
            <ExerciseCard key={`${selected}-${e.id}`} ex={e.id} log={log} />
          ))}
        </>
      )}
    </div>
  );
}

function ExerciseCard({ ex, log }: { ex: ExId; log: DayLog | undefined }) {
  const { challenge: c, selected, saveDay, startRest, stopRest, notify } = useApp();
  const plan = c.plan[ex];
  const sets = daySets(c, log, ex);
  const done = exDone(sets);
  const name = EXERCISES.find((e) => e.id === ex)!.name;

  function write(next: SetLog[]) {
    const all = Object.fromEntries(EXERCISES.map((e) => [e.id, e.id === ex ? next : daySets(c, log, e.id)])) as DayLog["ex"];
    saveDay({ date: selected, ex: all });
    return all;
  }

  function tick(i: number) {
    const s = sets[i];
    const next = sets.map((x, j) => (j === i ? (x.done ? { ...x, done: false } : { ...x, reps: x.reps ?? plan.reps, done: true }) : x));
    const all = write(next);
    if (s.done) return;
    const dayDone = EXERCISES.every((e) => exDone(all[e.id]));
    if (dayDone) {
      stopRest();
    } else if (exDone(next)) {
      stopRest();
      notify(`${name} zrobione`);
    } else if (c.restSec > 0) {
      primeSound();
      startRest(c.restSec);
    }
  }

  const total = repsDone(sets);
  const target = sets.length * plan.reps;
  const planChanged = !!log?.ex?.[ex] && !sets.some((s) => s.done) && (sets.length !== plan.sets || sets.some((s) => s.kg !== plan.kg));

  return (
    <section className={`card item ${done ? "is-done" : ""}`}>
      <div className="item-main">
        <div className="item-text">
          <h2>{name}</h2>
          <p className="muted small">
            {plan.sets} × {plan.reps}
            {plan.kg > 0 ? ` · +${formatKg(plan.kg)} kg w plecaku` : " · masa ciała"}
          </p>
        </div>
        <span className={`ex-total ${done ? "on" : ""}`}>
          {total}
          <small>/{target}</small>
        </span>
      </div>

      <div className="sets">
        {sets.map((s, i) => (
          <div key={i} className={`set ${s.done ? "done" : ""}`}>
            <span className="set-n">{i + 1}</span>
            <NumInput
              value={s.reps}
              placeholder={plan.reps}
              unit="powt."
              label={`${name}, seria ${i + 1}: powtórzenia`}
              onChange={(reps) => write(sets.map((x, j) => (j === i ? { ...x, reps } : x)))}
            />
            <NumInput
              value={s.kg}
              placeholder={0}
              unit="kg"
              decimal
              blankZero
              label={`${name}, seria ${i + 1}: obciążenie`}
              onChange={(kg) => write(sets.map((x, j) => (j === i ? { ...x, kg: kg ?? 0 } : x)))}
            />
            <Tick done={s.done} onClick={() => tick(i)} label={`${name}: seria ${i + 1} ${s.done ? "zrobiona" : "do odhaczenia"}`} size="sm" />
          </div>
        ))}
      </div>

      <div className="ex-actions">
        <button className="link small" onClick={() => write([...sets, { reps: null, kg: sets[sets.length - 1]?.kg ?? plan.kg, done: false }])}>
          + seria
        </button>
        {sets.length > 1 && !sets[sets.length - 1].done && (
          <button className="link small" onClick={() => write(sets.slice(0, -1))}>
            − seria
          </button>
        )}
        {planChanged && (
          <button className="link small" onClick={() => write(setsFromPlan(plan))}>
            Ustaw wg planu
          </button>
        )}
      </div>
    </section>
  );
}

function NumInput({
  value,
  onChange,
  placeholder,
  unit,
  label,
  decimal = false,
  blankZero = false,
}: {
  blankZero?: boolean;
  value: number | null;
  onChange: (n: number | null) => void;
  placeholder: number;
  unit: string;
  label: string;
  decimal?: boolean;
}) {
  const shown = (v: number | null) => numText(blankZero && v === 0 ? null : v);
  const [text, setText] = useState(shown(value));
  useEffect(() => {
    setText(shown(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <label className="num-field">
      <input
        inputMode={decimal ? "decimal" : "numeric"}
        value={text}
        placeholder={numText(placeholder)}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const n = parseNum(text);
          if (Number.isNaN(n)) return setText(shown(value));
          if (n !== value && !(blankZero && n === null && value === 0)) onChange(n);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      <span>{unit}</span>
    </label>
  );
}
