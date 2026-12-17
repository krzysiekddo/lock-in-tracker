import { useEffect } from "react";
import { weekDays, WEEKDAYS_SHORT } from "../lib/dates";
import { dayState, inChallenge, streakInfo } from "../lib/challenge";
import { useApp } from "./common";

/** Filled flame; `lit` = orange, otherwise a grey outline-ish flame. */
export function Flame({ size = 28, lit }: { size?: number; lit: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`flame ${lit ? "lit" : ""}`}>
      <path
        className="flame-outer"
        d="M12 2.5c.6 3.2 2.6 4.9 4.3 6.8 1.5 1.7 2.7 3.6 2.7 6.1A7 7 0 0 1 12 22.5a7 7 0 0 1-7-7.1c0-2.4 1-4.3 2.5-5.8.2 1.8 1 3 2.2 3.6-.3-3.9 1-7.4 2.3-10.7Z"
      />
      <path className="flame-inner" d="M12 12.5c.4 1.6 1.4 2.4 2.1 3.4.5.7.9 1.4.9 2.3a3 3 0 0 1-6 0c0-1.3.7-2.2 1.5-3 .2.7.6 1.1 1 1.3-.1-1.4.1-2.7.5-4Z" />
    </svg>
  );
}

/** Small pill in the header: flame + count, grey until today is done. */
export function StreakBadge() {
  const { challenge, byDate, today } = useApp();
  const s = streakInfo(challenge, byDate, today);
  return (
    <span
      className={`streak-badge ${s.doneToday ? "done" : s.atRisk ? "risk" : ""}`}
      aria-label={`Seria: ${s.count} dni${s.doneToday ? ", dziś zaliczone" : ""}`}
    >
      <Flame size={18} lit={s.doneToday} />
      {s.count}
    </span>
  );
}

const plural = (n: number) => (n === 1 ? "dzień" : "dni");

/** Duolingo-style card: the count, this week's flames and what to do today. */
export function StreakCard() {
  const { challenge: c, byDate, today } = useApp();
  const s = streakInfo(c, byDate, today);
  const week = weekDays(today);

  const msg = s.doneToday
    ? s.count >= s.best && s.count > 1
      ? "Dziś zaliczone. To Twoja najdłuższa seria! 🔥"
      : "Dziś zaliczone. Seria rośnie! 🔥"
    : s.atRisk
      ? `Zrób dziś trening, bo seria ${s.count} ${plural(s.count)} przepadnie o północy!`
      : "Zalicz dziś wszystkie ćwiczenia i zacznij serię.";

  return (
    <section className={`card streak-card ${s.doneToday ? "done" : s.atRisk ? "risk" : "idle"}`}>
      <div className="streak-top">
        <Flame size={52} lit={s.doneToday} />
        <div className="streak-num">
          <strong>{s.count}</strong>
          <span>{s.count === 1 ? "dzień z rzędu" : "dni z rzędu"}</span>
        </div>
        {s.best > 0 && (
          <span className="streak-best">
            rekord
            <strong>{s.best}</strong>
          </span>
        )}
      </div>
      <div className="streak-week">
        {week.map((d, i) => {
          const st = inChallenge(c, d) ? dayState(c, byDate.get(d), d, today) : "off";
          return (
            <span key={d} className={`sw ${st} ${d === today ? "is-today" : ""}`}>
              <span className="sw-dot">{st === "done" ? <Flame size={18} lit /> : null}</span>
              <span className="sw-name">{WEEKDAYS_SHORT[i]}</span>
            </span>
          );
        })}
      </div>
      <p className="streak-msg">{msg}</p>
    </section>
  );
}

/** Full-screen moment when the day's last set is ticked. */
export function StreakCelebration({ count, onClose }: { count: number; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className="celebrate" role="dialog" aria-label={`Seria ${count} ${plural(count)}`} onClick={onClose}>
      <div className="celebrate-flame">
        <Flame size={140} lit />
      </div>
      <strong className="celebrate-num">{count}</strong>
      <p className="celebrate-text">{count === 1 ? "Pierwszy dzień serii!" : `${count} dni z rzędu!`}</p>
      <p className="celebrate-sub">Dzień zaliczony. Wróć jutro i nie przerywaj serii.</p>
      <button className="primary">Dalej</button>
    </div>
  );
}
