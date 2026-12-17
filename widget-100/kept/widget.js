// 100 dni: the streak of the home-workout challenge. Calm dark card when today is done,
// a loud red one with a yellow flame when today's workout is still open.
const UID = "PENDING_UID";
const DOC = "https://firestore.googleapis.com/v1/projects/lock-in-fe8b4/databases/(default)/documents/widget/" + UID;
const APP = "https://krzysiekddo.github.io/lock-in-tracker/";
const TEST_DAYS = [25, 50, 75, 100];

const P = (light, dark) => ({ light, dark });
const WHITE = "#FFFFFF";

// from start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const dni = n => (n === 1 ? "dzień" : "dni");

/** What the widget shows, worked out from the saved summary and the clock. */
function view(ctx) {
  const s = ctx.state, today = dayOf(ctx.now, ctx.timeZone);
  const last = s.lastDone ? dayOf(s.lastDone) : NaN;
  const start = s.start ? dayOf(s.start) : NaN;
  const doneToday = last === today;
  const alive = doneToday || last === today - 1;
  const streak = alive ? s.streak : 0;
  const dayNo = isNaN(start) ? 0 : today - start + 1;
  const inside = dayNo >= 1 && dayNo <= (s.length || 100);
  const mode = !s.loaded || !inside ? "calm" : doneToday ? "done" : "loud";
  const doneDay = d => alive && !isNaN(last) && d <= last && d > last - streak;
  const nextTest = TEST_DAYS.find(n => n > dayNo || (n === dayNo && !doneToday));
  const verdict = mode === "calm" ? (dayNo > (s.length || 100) ? "Wyzwanie ukończone" : "Czekam na start") : doneToday ? "Dziś zaliczone" : streak > 0 ? "Zrób trening!" : "Zacznij serię!";
  return { today, streak, best: Math.max(s.best || 0, streak), dayNo, length: s.length || 100, mode, doneDay, nextTest, verdict };
}

const COLORS = {
  done: { ground: P("#22170F", "#17100A"), flame: "#FF8A00", num: "#2A1505", gray: "#FFFFFFB8", soft: "#FFFFFF2E" },
  loud: { ground: P("#C8102E", "#A30C24"), flame: "#FFD23F", num: "#5A0A12", gray: "#FFFFFFD9", soft: "#FFFFFF40" },
  calm: { ground: P("#22170F", "#17100A"), flame: "#5B463A", num: WHITE, gray: "#FFFFFFB8", soft: "#FFFFFF2E" },
};

// The flame: 1 path in its own 0...1 box, the number sits low inside it.
const FLAME_D = [["M", 0.52, 0], ["C", 0.6, 0.2, 0.9, 0.38, 0.9, 0.66], ["C", 0.9, 0.86, 0.72, 1, 0.5, 1], ["C", 0.28, 1, 0.1, 0.86, 0.1, 0.66],
  ["C", 0.1, 0.48, 0.24, 0.36, 0.3, 0.22], ["C", 0.34, 0.32, 0.38, 0.36, 0.44, 0.38], ["C", 0.42, 0.24, 0.46, 0.1, 0.52, 0], ["Z"]];
const flame = (w, h, color, o = {}) => Path({ d: FLAME_D, fill: color, width: w, height: h, accentable: true, ...o });

widget = {
  layout: 2,
  initialState: { loaded: false, streak: 0, best: 0, lastDone: "", start: "", length: 100 },
  refreshMinutes: 30,

  async load(ctx) {
    const r = await fetch(DOC);
    if (!r.ok) throw new Error("HTTP " + r.status + " for streak: " + (await r.text()).slice(0, 200));
    const f = (await r.json()).fields || {};
    const num = k => +(f[k]?.integerValue ?? f[k]?.doubleValue ?? 0);
    const str = k => f[k]?.stringValue ?? "";
    Object.assign(ctx.state, { loaded: true, streak: num("streak"), best: num("best"), lastDone: str("lastDone"), start: str("start"), length: num("length") || 100 });
  },

  timeline(ctx) {
    // Midnight turns a done day into an open one; 18:00 gets louder in a Smart Stack.
    const d = new Date(ctx.now), at18 = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18).getTime();
    return [...(at18 > ctx.now ? [{ at: at18, state: {} }] : []), ...midnights(ctx.now)];
  },
  relevantNow(ctx) {
    const v = view(ctx);
    return v.mode === "loud" && new Date(ctx.now).getHours() >= 18;
  },

  actions: {
    async refresh(ctx) { await widget.load(ctx); },
  },

  render(ctx) {
    const f = ctx.family, W = ctx.width, H = ctx.height, v = view(ctx), C = COLORS[v.mode];
    const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: WHITE, lineLimit: 1, ...o });
    const gray = (s, font = 15, o = {}) => t(s, font, "regular", { color: C.gray, ...o });
    const root = { containerBackground: { linear: [C.ground, C.ground] }, tint: C.flame, color: WHITE, design: "rounded", lineGap: 3, padding: 4, ...FULL };

    // The flame with the count inside.
    const big = (w, h) => {
      const digits = String(v.streak).length, font = h >= 200 ? (digits > 2 ? 48 : 60) : digits > 2 ? 28 : 34;
      return ZStack({ width: w, height: h, label: "Seria " + v.streak + " " + dni(v.streak) },
        flame(w, h, C.flame),
        t(v.streak, font, "bold", { color: C.num, contentTransition: "numericText", offset: { x: 0, y: h * 0.2 }, monospacedDigit: false }));
    };

    // The last 7 days: a small flame for each done day, a ring for today.
    const week = (size, labels) => HStack({ spacing: 0, maxWidth: "infinity" }, [6, 5, 4, 3, 2, 1, 0].map(i => {
      const d = v.today - i, done = v.doneDay(d), isToday = i === 0;
      const mark = done ? flame(size * 0.8, size, C.flame) : Circle({ fill: isToday ? "clear" : C.soft, stroke: isToday ? WHITE : undefined, lineWidth: isToday ? 2 : undefined, width: size * 0.8, height: size * 0.8 });
      const name = sayDay(d, "pl-PL", { weekday: "short" }).replace(".", "");
      return [VStack({ spacing: 4, label: name + (done ? ", zaliczony" : isToday ? ", dziś" : ", bez treningu") },
        ZStack({ width: size, height: size }, mark),
        labels ? t(name, 13, isToday ? "bold" : "regular", { color: isToday ? WHITE : C.gray, fixedSize: true }) : null), i ? Spacer({ minLength: 0 }) : null];
    }));

    const refresh = Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Odśwież", font: 17, color: C.gray, width: 32, height: 32 }));
    const open = Link(APP, HStack({ spacing: 6, height: 40, padding: { horizontal: 16 }, maxWidth: "infinity", background: WHITE, cornerRadius: 12 },
      Icon("barbell", { font: 17, weight: "semibold", color: v.mode === "loud" ? "#A30C24" : "#22170F" }),
      t(v.mode === "done" ? "Otwórz apkę" : "Do treningu", 15, "semibold", { color: v.mode === "loud" ? "#A30C24" : "#22170F" })));
    const dayLine = v.mode === "calm" && v.dayNo < 1 ? "Wyzwanie 100 dni" : "Dzień " + Math.min(Math.max(v.dayNo, 1), v.length) + " z " + v.length;
    const verdict = (font = 20) => t(v.verdict, font, "bold", { lineLimit: 1, minScale: 0.7 });

    if (f === "small") {
      return VStack({ ...root, align: "leading", spacing: 0 },
        HStack({ align: "top", spacing: 8 },
          VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" },
            gray("Seria", 15),
            t(v.streak + " " + dni(v.streak), 34, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.7 })),
          flame(38, 46, C.flame, { label: v.mode === "done" ? "Płomień zapalony" : "Płomień czeka" })),
        Spacer({ minLength: 4 }),
        VStack({ align: "leading", spacing: 6 }, verdict(15), gray(dayLine, 13)));
    }

    if (f === "medium") {
      const fh = H - 32, fw = Math.round(fh * 0.82);
      return HStack({ ...root, spacing: 16, align: "center" },
        HStack({ margin: { vertical: -4, leading: -4 } }, big(fw, fh)),
        VStack({ align: "leading", spacing: 8, ...FULL },
          HStack({ spacing: 0, align: "top" },
            VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, gray(v.streak === 1 ? "dzień z rzędu" : "dni z rzędu", 15), verdict(20)),
            HStack({ margin: { top: -4, trailing: -4 } }, refresh)),
          gray(dayLine, 15),
          Spacer({ minLength: 4 }),
          week(20, false)));
    }

    const wide = f === "extraWide";
    const hero = (fw, fh) => HStack({ spacing: 16, align: "center", maxWidth: "infinity" },
      big(fw, fh),
      VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading" },
        gray(v.streak === 1 ? "dzień z rzędu" : "dni z rzędu", 15),
        verdict(28),
        gray(v.mode === "loud" ? "Seria przepada o północy" : dayLine, 15, { lineLimit: 2 }),
        v.mode === "loud" ? Text({ date: new Date(new Date(ctx.now).setHours(24, 0, 0, 0)).getTime(), style: "timer", font: 17, weight: "semibold", color: WHITE, monospacedDigit: true }) : gray("Rekord: " + v.best + " " + dni(v.best), 15)));
    const facts = VStack({ align: "leading", spacing: 8, maxWidth: "infinity" },
      HStack(gray("Wyzwanie", 15), Spacer(), t(dayLine, 15, "semibold")),
      HStack(gray("Najdłuższa seria", 15), Spacer(), t(v.best + " " + dni(v.best), 15, "semibold")),
      HStack(gray("Następny test maxów", 15), Spacer(), t(v.nextTest ? "dzień " + v.nextTest : "—", 15, "semibold")));
    const progress = VStack({ align: "leading", spacing: 8, maxWidth: "infinity" },
      HStack(gray("Do końca wyzwania", 15), Spacer(), t(Math.max(0, v.length - Math.max(v.dayNo, 0)) + " dni", 15, "semibold")),
      ZStack({ align: "leading", height: 12, maxWidth: "infinity", clip: "capsule" }, Capsule({ fill: C.soft }),
        Capsule({ fill: C.flame, width: Math.max(12, (wide ? (W - 72) / 2 : W - 40) * Math.min(1, Math.max(v.dayNo, 0) / v.length)) })),
      HStack({ spacing: 0, maxWidth: "infinity" }, TEST_DAYS.map((n, i) => [i ? Spacer({ minLength: 0 }) : null,
        t((n <= v.dayNo ? "✓ " : "") + "dzień " + n, 13, n === v.nextTest ? "bold" : "regular", { color: n === v.nextTest ? WHITE : C.gray, fixedSize: true })])),
      gray("Testy maxów co 25 dni", 13));

    if (wide) {
      return HStack({ ...root, spacing: 32, align: "top" },
        VStack({ spacing: 16, ...FULL }, gray("Seria 100 dni", 15, { maxWidth: "infinity", frameAlign: "leading", height: 24 }), hero(120, 146), Spacer({ minLength: 0 }), HStack({ margin: { horizontal: -4, bottom: -4 } }, open)),
        VStack({ spacing: 16, ...FULL }, HStack({ height: 24 }, Spacer(), HStack({ margin: { top: -4, trailing: -4 } }, refresh)), week(30, true), facts, Spacer({ minLength: 0 }), progress));
    }

    const xl = f === "extraLarge";
    return VStack({ ...root, spacing: 16, align: "leading" },
      HStack({ align: "top" }, gray("Seria 100 dni", 15), Spacer(), HStack({ margin: { top: -4, trailing: -4 } }, refresh)),
      hero(Math.round(H * (xl ? 0.24 : 0.29) * 0.82), Math.round(H * (xl ? 0.24 : 0.29))),
      week(30, true),
      xl ? facts : gray(dayLine + " · rekord " + v.best + " " + dni(v.best), 15),
      xl ? progress : null,
      Spacer({ minLength: 0 }),
      HStack({ margin: { horizontal: -4, bottom: -4 } }, open));
  },

  extraWide: ctx => widget.render(ctx),
  leftOut: { small: ["refresh"] },

  lockScreen: {
    circular: ctx => { const v = view(ctx); return VStack({ spacing: 0 }, Icon("fire", { font: 17, style: v.mode === "done" ? "fill" : undefined }), Text(String(v.streak), { font: 20, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const v = view(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      HStack({ spacing: 4 }, Icon("fire", { font: 14, style: "fill" }), Text("Seria " + v.streak + " " + dni(v.streak), { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })),
      Text(v.verdict, { font: 15, lineLimit: 1 }),
      Text(v.mode === "calm" && v.dayNo < 1 ? "Wyzwanie 100 dni" : "Dzień " + Math.min(Math.max(v.dayNo, 1), v.length) + " z " + v.length, { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const v = view(ctx); return Text("Seria " + v.streak + " · " + (v.mode === "done" ? "zaliczone" : v.mode === "loud" ? "trening!" : "100 dni")); },
  },
};
