import { FirebaseError } from "firebase/app";
import { onAuthStateChanged, signInWithPopup, signOut, type Auth, type User } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { auth, db, googleProvider } from "./firebase";
import { todayKey } from "./lib/dates";
import { lastDoneDate, newChallenge, streakInfo, suggestAll, uid } from "./lib/challenge";
import { useSettings } from "./lib/settings";
import { reloadToLatest, useUpdateAvailable } from "./lib/update";
import { saveChallenge, saveDay, saveWidgetSummary, useServerStatus, useUserData } from "./lib/store";
import { EXERCISES, type Challenge, type DayLog, type ExId, type ExPlan, type MaxResult } from "./lib/types";
import { AppCtx, Icon, Sheet } from "./ui/common";
import { MaxTestForm } from "./ui/MaxTest";
import { PlanEditor } from "./ui/PlanEditor";
import { PlanView } from "./ui/PlanView";
import { Progress } from "./ui/Progress";
import { SettingsPanel } from "./ui/Settings";
import { StreakCelebration } from "./ui/Streak";
import { RestTimer } from "./ui/RestTimer";
import { Today } from "./ui/Today";

const BRAND = "100 dni";

const IGNORED_ERRORS = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];

const ERROR_MESSAGES: Record<string, string> = {
  "auth/popup-blocked": "Przeglądarka zablokowała okno logowania. Zezwól na wyskakujące okna i spróbuj ponownie.",
  "auth/unauthorized-domain": "Ta domena nie jest dodana w Firebase: Authentication > Settings > Authorized domains.",
  "auth/operation-not-allowed": "Logowanie Google nie jest włączone w Firebase: Authentication > Sign-in method.",
  "auth/configuration-not-found": "Authentication nie jest jeszcze włączone w tym projekcie Firebase.",
  "auth/network-request-failed": "Brak połączenia. Sprawdź internet i spróbuj ponownie.",
};

export function App() {
  if (!auth || !db) {
    return (
      <main className="center-screen">
        <p className="brand">{BRAND}</p>
        <p className="muted">
          Brakuje konfiguracji Firebase. Skopiuj <code>.env.example</code> do <code>.env</code>, uzupełnij wartości i uruchom
          aplikację ponownie.
        </p>
      </main>
    );
  }
  return <AuthGate auth={auth} db={db} />;
}

function AuthGate({ auth, db }: { auth: Auth; db: Firestore }) {
  // undefined = Firebase has not restored the session yet
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), [auth]);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      const code = e instanceof FirebaseError ? e.code : "";
      if (!IGNORED_ERRORS.includes(code)) {
        console.error(e);
        setError(ERROR_MESSAGES[code] ?? "Logowanie się nie udało. Spróbuj ponownie.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (user === undefined) return <Loading />;
  if (user) return <Home db={db} user={user} />;

  return (
    <main className="center-screen login">
      <p className="brand">{BRAND}</p>
      <h1>Pompki, podciągnięcia, przysiady. Codziennie, przez 100 dni.</h1>
      <p className="muted">Zaczynasz od testu maxów, ustawiasz serie i powtórzenia, a potem odhaczasz każdy dzień.</p>
      <button className="primary" disabled={busy} onClick={signIn}>
        Zaloguj się przez Google
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}

function Loading() {
  return (
    <main className="center-screen">
      <p className="brand pulse">{BRAND}</p>
    </main>
  );
}

type Tab = "today" | "plan" | "history";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "today", label: "Dziś", icon: "today" },
  { id: "plan", label: "Plan", icon: "plan" },
  { id: "history", label: "Postęp", icon: "trophy" },
];

function Home({ db, user }: { db: Firestore; user: User }) {
  const data = useUserData(db, user.uid);
  const [tab, setTab] = useState<Tab>("today");
  const [today, setToday] = useState(todayKey);
  const [selected, setSelected] = useState(today);
  const [toast, setToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [afterTest, setAfterTest] = useState<Record<ExId, MaxResult> | null>(null);
  const [settings, updateSettings] = useSettings();
  const updateAvailable = useUpdateAvailable();
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const endRest = useCallback(() => setRest(null), []);
  const restDone = useCallback(() => {
    setRest(null);
    setToast("Koniec przerwy — następna seria 💪");
  }, []);

  // Roll over to the new day when the app is reopened after midnight.
  useEffect(() => {
    const check = () => {
      const now = todayKey();
      setToday((prev) => {
        if (prev !== now) setSelected((s) => (s === prev ? now : s));
        return now;
      });
    };
    const id = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const serverProblem = useServerStatus(db, user.uid, data.pendingWrites);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!data.pendingWrites) return setStuck(false);
    const t = setTimeout(() => setStuck(true), 10_000);
    return () => clearTimeout(t);
  }, [data.pendingWrites]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const byDate = useMemo(() => new Map(data.days.map((d) => [d.date, d])), [data.days]);

  // Streak: celebrate the moment today turns done, and keep the widget's summary current.
  const info = useMemo(() => (data.challenge ? streakInfo(data.challenge, byDate, today) : null), [data.challenge, byDate, today]);
  const [celebrate, setCelebrate] = useState<number | null>(null);
  const wasDone = useRef<boolean | null>(null);
  useEffect(() => {
    if (!info || data.loading) return;
    if (wasDone.current === false && info.doneToday) setCelebrate(info.count);
    wasDone.current = info.doneToday;
  }, [info, data.loading]);
  const closeCelebrate = useCallback(() => setCelebrate(null), []);

  const lastWidget = useRef("");
  useEffect(() => {
    const c = data.challenge;
    if (data.loading || data.pendingWrites || data.error) return;
    // Written even before the challenge starts, so the widget always finds its document.
    const summary =
      c && info
        ? { streak: info.count, best: info.best, lastDone: lastDoneDate(c, byDate, today) ?? "", start: c.start, length: c.length }
        : { streak: 0, best: 0, lastDone: "", start: "", length: 100 };
    const key = JSON.stringify(summary);
    if (key === lastWidget.current) return;
    lastWidget.current = key;
    saveWidgetSummary(db, user.uid, summary).catch((e) => console.warn("widget summary", e));
  }, [data.challenge, data.loading, data.pendingWrites, data.error, info, byDate, today, db, user.uid]);

  const storeChallenge = useCallback(
    (c: Challenge, message?: string) => {
      saveChallenge(db, user.uid, c).catch((e) => {
        console.error(e);
        setToast("Serwer nie przyjął zmian.");
      });
      if (message) setToast(message);
    },
    [db, user.uid],
  );

  const storeDay = useCallback(
    (day: DayLog) => {
      saveDay(db, user.uid, day).catch((e) => {
        console.error(e);
        setToast("Serwer nie przyjął zmian.");
      });
    },
    [db, user.uid],
  );

  const banner =
    serverProblem ??
    (stuck ? "Zmiany są zapisane na tym urządzeniu, ale jeszcze nie dotarły na serwer. Sprawdź połączenie z internetem." : null);

  if (data.error) {
    return (
      <main className="center-screen">
        <p className="brand">{BRAND}</p>
        <p className="error">{data.error}</p>
      </main>
    );
  }
  if (data.loading) return <Loading />;

  if (!data.challenge) {
    return (
      <>
        {banner && <SyncBanner text={banner} />}
        <Onboarding
          onStart={(c) => {
            storeChallenge(c);
            setSelected(todayKey());
            setTab("today");
          }}
        />
      </>
    );
  }

  const challenge = data.challenge;

  function saveTest(results: Record<ExId, MaxResult>) {
    const date = todayKey();
    // A second test on the same day replaces that day's re-test, never the starting one.
    const first = [...challenge.tests].sort((a, b) => a.date.localeCompare(b.date))[0];
    const tests = [...challenge.tests.filter((t) => t.date !== date || t.id === first.id), { id: uid(), date, results }];
    storeChallenge({ ...challenge, tests }, "Test zapisany");
    setTestOpen(false);
    setAfterTest(results);
  }

  return (
    <AppCtx.Provider
      value={{
        db,
        user,
        challenge,
        days: data.days,
        byDate,
        today,
        selected,
        select: setSelected,
        openDay: (date) => {
          setSelected(date);
          setTab("today");
          window.scrollTo(0, 0);
        },
        saveDay: storeDay,
        saveChallenge: storeChallenge,
        openSettings: () => setSettingsOpen(true),
        openTest: () => setTestOpen(true),
        notify: setToast,
        startRest: (sec) => setRest({ endsAt: Date.now() + sec * 1000, total: sec }),
        stopRest: endRest,
      }}
    >
      <div className="app">
        {banner && <SyncBanner text={banner} />}
        {updateAvailable && !banner && (
          <button className="update-banner" onClick={reloadToLatest}>
            Jest nowa wersja aplikacji — <u>odśwież</u>
          </button>
        )}
        <main className="content">
          {tab === "today" && <Today />}
          {tab === "plan" && <PlanView />}
          {tab === "history" && <Progress />}
        </main>

        <nav className="tabbar" aria-label="Nawigacja">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`tab ${tab === t.id ? "active" : ""}`}
              onClick={() => {
                setTab(t.id);
                if (t.id === "today" && tab === "today") setSelected(today);
              }}
              aria-current={tab === t.id ? "page" : undefined}
            >
              <Icon name={t.icon} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        {rest && (
          <RestTimer
            endsAt={rest.endsAt}
            total={rest.total}
            onAdd={(sec) => setRest((r) => r && { endsAt: r.endsAt + sec * 1000, total: r.total + sec })}
            onDone={restDone}
            onSkip={endRest}
          />
        )}
        {celebrate !== null && <StreakCelebration count={celebrate} onClose={closeCelebrate} />}
        {testOpen && (
          <Sheet title="Test maxów" onClose={() => setTestOpen(false)}>
            <MaxTestForm previous={lastResults(challenge)} submitLabel="Zapisz wyniki" onSave={saveTest} />
          </Sheet>
        )}
        {afterTest && (
          <Sheet title="Nowe maxy" onClose={() => setAfterTest(null)}>
            <AfterTest
              results={afterTest}
              challenge={challenge}
              onApply={(plan) => {
                storeChallenge({ ...challenge, plan }, "Plan zaktualizowany");
                setAfterTest(null);
              }}
              onKeep={() => setAfterTest(null)}
            />
          </Sheet>
        )}
        {settingsOpen && (
          <Sheet title="Ustawienia" onClose={() => setSettingsOpen(false)}>
            <SettingsPanel settings={settings} update={updateSettings} onClose={() => setSettingsOpen(false)} />
          </Sheet>
        )}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </AppCtx.Provider>
  );
}

function SyncBanner({ text }: { text: string }) {
  return (
    <div className="sync-banner" role="alert">
      {text}
    </div>
  );
}

function lastResults(c: Challenge): Record<ExId, MaxResult> {
  return [...c.tests].sort((a, b) => a.date.localeCompare(b.date))[c.tests.length - 1].results;
}

/** After a re-test: compare with the start and offer the plan the new maxes suggest. */
function AfterTest({
  results,
  challenge,
  onApply,
  onKeep,
}: {
  results: Record<ExId, MaxResult>;
  challenge: Challenge;
  onApply: (plan: Record<ExId, ExPlan>) => void;
  onKeep: () => void;
}) {
  const start = [...challenge.tests].sort((a, b) => a.date.localeCompare(b.date))[0].results;
  const suggested = suggestAll(results);
  const [plan, setPlan] = useState<Record<ExId, ExPlan>>(() =>
    Object.fromEntries(EXERCISES.map((e) => [e.id, { ...suggested[e.id], kg: challenge.plan[e.id].kg }])) as Record<ExId, ExPlan>,
  );
  return (
    <div className="form">
      <section className="card list">
        {EXERCISES.map((e) => {
          const d = results[e.id].reps - start[e.id].reps;
          return (
            <div key={e.id} className="list-row">
              <span className="list-title">{e.name}</span>
              <span>
                <strong>{results[e.id].reps}</strong>
                {results[e.id].kg > 0 && <span className="muted small"> +{results[e.id].kg} kg</span>}
                {results[e.id].kg === start[e.id].kg && d !== 0 && (
                  <span className={`small ${d > 0 ? "up" : "down"}`}>
                    {" "}
                    ({d > 0 ? "+" : ""}
                    {d} od startu)
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </section>
      <p className="small">Plan dopasowany do nowych maxów (ok. 60% maksa na serię). Popraw, jeśli chcesz:</p>
      <PlanEditor plan={plan} maxes={results} onChange={setPlan} />
      <button className="primary" onClick={() => onApply(plan)}>
        Ustaw ten plan
      </button>
      <button className="secondary" onClick={onKeep}>
        Zostaw obecny plan
      </button>
    </div>
  );
}

/** First run: what the challenge is, the max test, then the daily plan. */
function Onboarding({ onStart }: { onStart: (c: Challenge) => void }) {
  const [step, setStep] = useState<"intro" | "test" | "plan">("intro");
  const [results, setResults] = useState<Record<ExId, MaxResult> | null>(null);
  const [plan, setPlan] = useState<Record<ExId, ExPlan> | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  if (step === "intro") {
    return (
      <main className="center-screen welcome">
        <p className="brand">{BRAND}</p>
        <h1>Najpierw sprawdźmy Twoją formę</h1>
        <p className="muted">
          Zrobisz test maxów: jedną serię do upadku pompek, podciągnięć i przysiadów. Na tej podstawie ustawię codzienny plan, a
          za 100 dni porównasz wyniki.
        </p>
        <button className="primary" onClick={() => setStep("test")}>
          Zaczynam test maxów
        </button>
        <button className="link" onClick={() => auth && signOut(auth)}>
          Wyloguj
        </button>
      </main>
    );
  }

  if (step === "test" || !results || !plan) {
    return (
      <main className="onboard">
        <p className="eyebrow">Krok 1 z 2</p>
        <h1>Test maxów</h1>
        <MaxTestForm
          previous={results ?? undefined}
          submitLabel="Dalej — ustaw plan"
          onSave={(r) => {
            setResults(r);
            setPlan(suggestAll(r));
            setStep("plan");
          }}
        />
      </main>
    );
  }

  return (
    <main className="onboard">
      <button className="link back-link" onClick={() => setStep("test")}>
        <Icon name="back" size={16} /> Wróć do testu
      </button>
      <p className="eyebrow">Krok 2 z 2</p>
      <h1>Codzienny plan</h1>
      <p className="muted">
        Podpowiedź: ok. 60% maksa w serii, żeby dało się to robić codziennie przez 100 dni. Ustaw serie, powtórzenia i obciążenie
        po swojemu — zmienisz je w każdej chwili w zakładce Plan.
      </p>
      <PlanEditor plan={plan} maxes={results} onChange={setPlan} />
      <button
        className="primary"
        onClick={() => {
          const today = todayKey();
          onStart(newChallenge(today, { id: uid(), date: today, results }, plan));
        }}
      >
        Zaczynamy — dzień 1
      </button>
    </main>
  );
}
