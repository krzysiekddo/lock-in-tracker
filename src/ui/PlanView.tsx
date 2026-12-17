import { useEffect, useRef, useState } from "react";
import { lastTest } from "../lib/challenge";
import type { ExId, ExPlan } from "../lib/types";
import { SettingsButton, useApp } from "./common";
import { PlanEditor } from "./PlanEditor";

const RESTS = [
  { sec: 0, label: "Wył." },
  { sec: 60, label: "1 min" },
  { sec: 90, label: "1,5 min" },
  { sec: 120, label: "2 min" },
  { sec: 180, label: "3 min" },
];

export function PlanView() {
  const { challenge: c, saveChallenge } = useApp();
  const [plan, setPlan] = useState(c.plan);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(c);
  latest.current = c;

  // Save shortly after the last tap, so a row of +/- taps is one write.
  function change(next: Record<ExId, ExPlan>) {
    setPlan(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveChallenge({ ...latest.current, plan: next }, "Plan zapisany"), 600);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Plan</p>
          <h1>Codzienny trening</h1>
        </div>
        <SettingsButton />
      </header>

      <p className="muted small">
        Zmiany działają od dziś. Dni, w których coś już odhaczyłeś, zostają tak, jak je zrobiłeś. Gdy seria idzie lekko kilka dni
        z rzędu, dodaj 1–2 powtórzenia albo 2,5 kg do plecaka.
      </p>

      <PlanEditor plan={plan} maxes={lastTest(c).results} onChange={change} />

      <div className="section-head">
        <h2>Przerwa między seriami</h2>
      </div>
      <div className="segmented rests" role="radiogroup" aria-label="Przerwa między seriami">
        {RESTS.map((r) => (
          <button
            key={r.sec}
            role="radio"
            aria-checked={c.restSec === r.sec}
            className={c.restSec === r.sec ? "selected" : ""}
            onClick={() => saveChallenge({ ...c, restSec: r.sec })}
          >
            {r.label}
          </button>
        ))}
      </div>
      <p className="muted small">Po odhaczeniu serii włącza się odliczanie z opcją „Pomiń”.</p>
    </div>
  );
}
