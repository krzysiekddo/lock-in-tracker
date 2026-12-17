import { useMemo } from "react";
import { formatShort } from "../lib/dates";
import { dateOfDay, dayNo, dayState, daySets, firstTest, formatResult, lastTest, repsDone, streakInfo } from "../lib/challenge";
import { EXERCISES, type ExId, type MaxTest } from "../lib/types";
import { Icon, SettingsButton, useApp } from "./common";

export function Progress() {
  const { challenge: c, byDate, days, today, openDay, openTest } = useApp();
  const first = firstTest(c);
  const last = lastTest(c);
  const tests = useMemo(() => [...c.tests].sort((a, b) => a.date.localeCompare(b.date)), [c.tests]);

  const stats = useMemo(() => {
    let done = 0;
    for (let n = 1; n <= c.length; n++) {
      const d = dateOfDay(c, n);
      if (d > today) break;
      if (dayState(c, byDate.get(d), d, today) === "done") done++;
    }
    const reps = Object.fromEntries(EXERCISES.map((e) => [e.id, 0])) as Record<ExId, number>;
    for (const d of days) {
      if (dayNo(c, d.date) < 1 || dayNo(c, d.date) > c.length) continue;
      for (const e of EXERCISES) reps[e.id] += repsDone(daySets(c, d, e.id));
    }
    return { done, reps, streak: streakInfo(c, byDate, today), current: Math.min(c.length, Math.max(1, dayNo(c, today))) };
  }, [c, byDate, days, today]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Postęp</p>
          <h1>Jak rosną maxy</h1>
        </div>
        <SettingsButton />
      </header>

      <div className="stats">
        <div className="stat stat-hero">
          <span className="stat-label">
            <Icon name="flame" size={16} /> Seria
          </span>
          <span className="stat-value">{stats.streak.count}</span>
          <span className="small">
            dni z rzędu · rekord {stats.streak.best}
            {stats.streak.atRisk ? " · dziś jeszcze nie zaliczone!" : ""}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Zaliczone dni</span>
          <span className="stat-value">
            {stats.done}
            <small>/{stats.current}</small>
          </span>
        </div>
        {EXERCISES.map((e) => (
          <div key={e.id} className="stat">
            <span className="stat-label">{e.name}</span>
            <span className="stat-value">{stats.reps[e.id].toLocaleString("pl-PL")}</span>
            <span className="muted small">powt. razem</span>
          </div>
        ))}
      </div>

      <div className="section-head">
        <h2>Maxy</h2>
        <button className="link" onClick={openTest}>
          Nowy test
        </button>
      </div>
      <section className="card list">
        {EXERCISES.map((e) => {
          const a = first.results[e.id];
          const b = last.results[e.id];
          const diff = b.reps - a.reps;
          return (
            <div key={e.id} className="max-row">
              <div className="max-main">
                <p className="list-title">{e.name}</p>
                <p className="muted small">
                  start {formatResult(a)}
                  {tests.length > 1 && ` → teraz ${formatResult(b)}`}
                </p>
              </div>
              {tests.length > 1 && <Spark tests={tests} ex={e.id} />}
              <div className="pr">
                <strong>{b.reps}</strong>
                {tests.length > 1 && b.kg === a.kg ? (
                  <span className={`small ${diff > 0 ? "up" : diff < 0 ? "down" : "muted"}`}>
                    {diff > 0 ? "+" : ""}
                    {diff}
                  </span>
                ) : (
                  <span className="muted small">{b.kg ? `+${b.kg} kg` : "powt."}</span>
                )}
              </div>
            </div>
          );
        })}
      </section>
      {tests.length === 1 && (
        <p className="muted small">Kolejne testy aplikacja podpowie w dniach 25, 50, 75 i 100. Możesz też zrobić test w każdej chwili.</p>
      )}

      <div className="section-head">
        <h2>100 dni</h2>
      </div>
      <section className="card grid100">
        <div className="cells">
          {Array.from({ length: c.length }, (_, i) => {
            const d = dateOfDay(c, i + 1);
            const st = dayState(c, byDate.get(d), d, today);
            const test = c.tests.some((t) => t.date === d);
            return (
              <button
                key={d}
                className={`cell ${st} ${d === today ? "is-today" : ""} ${test ? "has-test" : ""}`}
                onClick={() => d <= today && openDay(d)}
                aria-label={`Dzień ${i + 1}, ${formatShort(d)}`}
                title={`Dzień ${i + 1} · ${formatShort(d)}`}
              >
                {(i + 1) % 10 === 0 ? i + 1 : ""}
              </button>
            );
          })}
        </div>
        <div className="legend small muted">
          <span>
            <i className="cell done" /> zaliczony
          </span>
          <span>
            <i className="cell partial" /> część
          </span>
          <span>
            <i className="cell missed" /> opuszczony
          </span>
          <span>
            <i className="cell has-test" /> test maxów
          </span>
        </div>
      </section>

      {tests.length > 0 && (
        <>
          <div className="section-head">
            <h2>Testy</h2>
          </div>
          <section className="card list">
            {[...tests].reverse().map((t) => (
              <div key={t.id} className="list-row">
                <div>
                  <p className="list-title">
                    {t.date === c.start ? "Start" : `Dzień ${dayNo(c, t.date)}`} <span className="muted small">· {formatShort(t.date)}</span>
                  </p>
                  <p className="muted small">{EXERCISES.map((e) => `${e.short} ${formatResult(t.results[e.id])}`).join(" · ")}</p>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

/** Tiny line of max reps over the tests. */
function Spark({ tests, ex }: { tests: MaxTest[]; ex: ExId }) {
  const vals = tests.map((t) => t.results[ex].reps);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const w = 64;
  const h = 26;
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / (max - min || 1)) * (h - 6)]);
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill="currentColor" />
    </svg>
  );
}
