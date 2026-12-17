import { addDays, fromKey } from "./dates";
import { EXERCISES, type Challenge, type DayLog, type ExId, type ExPlan, type MaxResult, type MaxTest, type SetLog } from "./types";

export const LENGTH = 100;

/** Days when the app suggests re-testing maxes; the last one is the final test. */
export const TEST_DAYS = [25, 50, 75, 100];

export function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
}

/** 1-based day of the challenge for a date (may be < 1 or > length). */
export function dayNo(c: Challenge, date: string): number {
  return Math.round((fromKey(date).getTime() - fromKey(c.start).getTime()) / 86_400_000) + 1;
}

export function dateOfDay(c: Challenge, n: number): string {
  return addDays(c.start, n - 1);
}

export function inChallenge(c: Challenge, date: string): boolean {
  const n = dayNo(c, date);
  return n >= 1 && n <= c.length;
}

/**
 * Daily volume from a max: about 60% of the max per set, so all sets can be done clean
 * every day and still leave room to grow. Pull-ups get one more set as they are lower-rep.
 */
export function suggestPlan(m: MaxResult, ex: ExId): ExPlan {
  const reps = Math.max(1, Math.round(m.reps * 0.6));
  const sets = ex === "pullups" ? (m.reps <= 5 ? 5 : 4) : 4;
  return { sets, reps, kg: m.kg };
}

export function suggestAll(results: Record<ExId, MaxResult>): Record<ExId, ExPlan> {
  return Object.fromEntries(EXERCISES.map((e) => [e.id, suggestPlan(results[e.id], e.id)])) as Record<ExId, ExPlan>;
}

export function newChallenge(start: string, test: MaxTest, plan: Record<ExId, ExPlan>): Challenge {
  return { start, length: LENGTH, plan, tests: [test], restSec: 120 };
}

export function setsFromPlan(p: ExPlan): SetLog[] {
  return Array.from({ length: Math.max(1, p.sets) }, () => ({ reps: null, kg: p.kg, done: false }));
}

/** The day's sets: the saved log if there is one, otherwise fresh from the plan. */
export function daySets(c: Challenge, log: DayLog | undefined, ex: ExId): SetLog[] {
  return log?.ex?.[ex] ?? setsFromPlan(c.plan[ex]);
}

export function exDone(sets: SetLog[]): boolean {
  return sets.length > 0 && sets.every((s) => s.done);
}

export type DayState = "done" | "partial" | "missed" | "today" | "future" | "off";

export function dayState(c: Challenge, log: DayLog | undefined, date: string, today: string): DayState {
  if (!inChallenge(c, date)) return "off";
  const per = EXERCISES.map((e) => daySets(c, log, e.id));
  if (per.every(exDone)) return "done";
  if (date > today) return "future";
  const any = per.some((s) => s.some((x) => x.done));
  if (date === today) return any ? "partial" : "today";
  return any ? "partial" : "missed";
}

/** Reps actually done (ticked sets) for an exercise on a day. */
export function repsDone(sets: SetLog[]): number {
  return sets.reduce((a, s) => a + (s.done ? (s.reps ?? 0) : 0), 0);
}

/** Fully completed days in a row, ending today (today counts once it is done). */
export function streak(c: Challenge, byDate: Map<string, DayLog>, today: string): number {
  let n = 0;
  let d = today;
  if (dayState(c, byDate.get(d), d, today) !== "done") d = addDays(d, -1);
  while (inChallenge(c, d) && dayState(c, byDate.get(d), d, today) === "done") {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Longest run of fully completed days in the challenge so far. */
export function bestStreak(c: Challenge, byDate: Map<string, DayLog>, today: string): number {
  let best = 0;
  let run = 0;
  for (let n = 1; n <= c.length; n++) {
    const d = dateOfDay(c, n);
    if (d > today) break;
    if (dayState(c, byDate.get(d), d, today) === "done") best = Math.max(best, ++run);
    else if (d !== today) run = 0;
  }
  return best;
}

/** Most recent fully completed day, if any. */
export function lastDoneDate(c: Challenge, byDate: Map<string, DayLog>, today: string): string | null {
  for (let d = today; inChallenge(c, d); d = addDays(d, -1)) if (dayState(c, byDate.get(d), d, today) === "done") return d;
  return null;
}

export type StreakInfo = {
  /** Days in a row, counting today only once it is done. */
  count: number;
  doneToday: boolean;
  /** A streak is running but today is not done yet: it ends at midnight. */
  atRisk: boolean;
  best: number;
};

export function streakInfo(c: Challenge, byDate: Map<string, DayLog>, today: string): StreakInfo {
  const count = streak(c, byDate, today);
  const doneToday = dayState(c, byDate.get(today), today, today) === "done";
  return { count, doneToday, atRisk: !doneToday && count > 0 && inChallenge(c, today), best: bestStreak(c, byDate, today) };
}

export function lastTest(c: Challenge): MaxTest {
  return [...c.tests].sort((a, b) => a.date.localeCompare(b.date))[c.tests.length - 1];
}

export function firstTest(c: Challenge): MaxTest {
  return [...c.tests].sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** Day number on which a test is suggested, if `date` is one and it has not been done yet. */
export function testDue(c: Challenge, date: string): number | null {
  const n = dayNo(c, date);
  if (!TEST_DAYS.includes(n)) return null;
  const from = dateOfDay(c, n - 2);
  return c.tests.some((t) => t.date >= from && t.date > c.start) ? null : n;
}

export function formatKg(kg: number): string {
  return String(kg).replace(".", ",");
}

export function formatResult(r: MaxResult): string {
  return r.kg > 0 ? `${r.reps} × +${formatKg(r.kg)} kg` : `${r.reps}`;
}
