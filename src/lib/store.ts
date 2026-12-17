import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import type { Challenge, DayLog } from "./types";

// Lives under the existing lockin/{uid} root (covered by firestore.rules) in its own
// branch, so the old Lock In data is left untouched and never mixes in.
const challengeDoc = (db: Firestore, uid: string) => doc(db, "lockin", uid, "challenge", "c100");
const daysCol = (db: Firestore, uid: string) => collection(db, "lockin", uid, "challenge", "c100", "days");

export type UserData = {
  loading: boolean;
  error: string | null;
  challenge: Challenge | null;
  days: DayLog[];
  pendingWrites: boolean;
};

function describe(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const message = (e as { message?: string })?.message ?? "";
  if (code === "permission-denied")
    return "Serwer odrzucił dostęp. Sprawdź reguły w Firebase: Firestore Database > Rules.";
  if (code === "not-found" || /does not exist/i.test(message))
    return "Baza Firestore nie istnieje. Utwórz ją w Firebase: Firestore Database > Create database.";
  if (code === "unavailable" || code === "deadline-exceeded" || code === "timeout")
    return "Brak połączenia z bazą. Sprawdź internet.";
  return `Błąd bazy danych${code ? ` (${code})` : ""}.`;
}

export function useUserData(db: Firestore, uid: string): UserData {
  const [state, setState] = useState<UserData>({ loading: true, error: null, challenge: null, days: [], pendingWrites: false });

  useEffect(() => {
    let a = false;
    let b = false;
    const fail = (e: unknown) => {
      console.error(e);
      setState((s) => ({ ...s, loading: false, error: describe(e) }));
    };
    const unsubC = onSnapshot(
      challengeDoc(db, uid),
      { includeMetadataChanges: true },
      (snap) => {
        a = snap.metadata.hasPendingWrites;
        const data = snap.data() as { challenge?: Challenge } | undefined;
        setState((s) => ({ ...s, loading: false, challenge: data?.challenge ?? null, pendingWrites: a || b }));
      },
      fail,
    );
    const unsubD = onSnapshot(
      daysCol(db, uid),
      { includeMetadataChanges: true },
      (snap) => {
        b = snap.metadata.hasPendingWrites;
        const days = snap.docs.map((d) => ({ ...(d.data() as DayLog), date: d.id }));
        setState((s) => ({ ...s, days, pendingWrites: a || b }));
      },
      fail,
    );
    return () => {
      unsubC();
      unsubD();
    };
  }, [db, uid]);

  return state;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "timeout" })), ms)),
  ]);
}

/** Asks the server directly, so wrong rules or no connection show up as a clear message. */
export function useServerStatus(db: Firestore, uid: string, recheck: unknown): string | null {
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    withTimeout(getDocFromServer(challengeDoc(db, uid)), 12_000).then(
      () => alive && setProblem(null),
      (e) => {
        console.error(e);
        if (alive) setProblem(describe(e));
      },
    );
    return () => {
      alive = false;
    };
  }, [db, uid, recheck]);
  return problem;
}

export function saveChallenge(db: Firestore, uid: string, challenge: Challenge) {
  return setDoc(challengeDoc(db, uid), { challenge });
}

export function saveDay(db: Firestore, uid: string, day: DayLog) {
  return setDoc(doc(daysCol(db, uid), day.date), day);
}

export function deleteDay(db: Firestore, uid: string, date: string) {
  return deleteDoc(doc(daysCol(db, uid), date));
}

/** Removes the challenge and all its days, to start over. */
export async function deleteChallenge(db: Firestore, uid: string) {
  const days = await getDocs(daysCol(db, uid));
  const batch = writeBatch(db);
  days.forEach((d) => batch.delete(d.ref));
  batch.delete(challengeDoc(db, uid));
  return batch.commit();
}

/**
 * Public summary for the iPhone widget: only the streak numbers, no names or workouts.
 * Readable without sign-in (see firestore.rules), writable only by its owner.
 */
export type WidgetSummary = {
  streak: number;
  best: number;
  /** Last fully completed day (YYYY-MM-DD), or "" if none yet. */
  lastDone: string;
  start: string;
  length: number;
};

export function saveWidgetSummary(db: Firestore, uid: string, w: WidgetSummary) {
  return setDoc(doc(db, "widget", uid), { ...w, updatedAt: Date.now() });
}
