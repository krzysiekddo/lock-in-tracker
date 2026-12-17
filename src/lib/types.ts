export type ExId = "pushups" | "pullups" | "squats";

export const EXERCISES: { id: ExId; name: string; short: string }[] = [
  { id: "pushups", name: "Pompki", short: "Pompki" },
  { id: "pullups", name: "Podciągnięcia", short: "Podciąg." },
  { id: "squats", name: "Przysiady", short: "Przysiady" },
];

export const EX_NAME: Record<ExId, string> = { pushups: "Pompki", pullups: "Podciągnięcia", squats: "Przysiady" };

/** Daily target for one exercise. kg = extra load in the backpack (0 = bodyweight). */
export type ExPlan = { sets: number; reps: number; kg: number };

/** One max test: the most clean reps in a single set, with the load used. */
export type MaxResult = { reps: number; kg: number };

export type MaxTest = { id: string; date: string; results: Record<ExId, MaxResult> };

export type Challenge = {
  /** Day 1 of the challenge (YYYY-MM-DD). */
  start: string;
  length: number;
  plan: Record<ExId, ExPlan>;
  tests: MaxTest[];
  /** Rest between sets, seconds; 0 turns the timer off. */
  restSec: number;
};

export type SetLog = { reps: number | null; kg: number; done: boolean };

/** What was done on one calendar day; the document id is the date. */
export type DayLog = { date: string; ex: Record<ExId, SetLog[]> };
