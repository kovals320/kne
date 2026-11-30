// How well each weather model forecast rain in Nir Eliyahu, scored against the measured rain (rain_daily).
// Open-Meteo's historical-forecast API keeps each model's short-range forecasts (the first hours of every run,
// joined into one series) from January 2024. Recomputed once a day.

import { unstable_cache } from "next/cache";
import { getDays } from "@/modules/rain/data";
import { LAT, LON, MODELS } from "@/modules/rain/forecast";

const MIN_DAYS = 150; // a model needs this many scored days to be ranked

const FROM = "2024-01-01";
const WET = 1; // mm: a "rain day", for the model and for the gauge alike
const RAIN_MONTHS = new Set([9, 10, 11, 12, 1, 2, 3, 4, 5]); // dry summer days would make every model look perfect

export type ModelScore = {
  id: string;
  name: string;
  days: number; // days scored
  hits: number; // forecast rain, it rained
  misses: number; // no rain forecast, it rained
  falseAlarms: number; // rain forecast, it stayed dry
  score: number; // % hits / (hits + misses + false alarms): how often it was right when rain was in play
  detected: number; // % of rain days it forecast
  error: number; // average mm off on days it rained
};
export type Accuracy = {
  models: ModelScore[]; // best first
  from: string;
  to: string;
  rainDays: number;
  window: string; // which daily window the gauge matches best (see below)
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (date: string, n: number) => iso(new Date(Date.parse(date + "T00:00:00Z") + n * 86_400_000));

type Hourly = { time: string[]; [k: string]: (number | null)[] | string[] };

// The gauge's "day" may be the calendar day, or (as at Israeli weather stations) 08:00 to 08:00.
// Each model's hourly rain is summed both ways; the window that fits the gauge best is used for all models.
const WINDOWS = [
  { key: "calendar", label: "יום קלנדרי (00:00–24:00)", start: 0 }, // date D = D 00:00 .. D+1 00:00
  { key: "08-prev", label: "08:00 ביום הקודם עד 08:00", start: -16 }, // date D = D-1 08:00 .. D 08:00
  { key: "08-next", label: "08:00 עד 08:00 למחרת", start: 8 }, // date D = D 08:00 .. D+1 08:00
] as const;

function dailyTotals(h: Hourly, model: string, startHour: number) {
  const values = h[`precipitation_${model}`] as (number | null)[] | undefined;
  const out = new Map<string, number>();
  if (!values) return out;
  const count = new Map<string, number>();
  h.time.forEach((t, k) => {
    const v = values[k];
    if (typeof v !== "number") return;
    // shift so the window starts at 00:00, then the shifted calendar date is the gauge date
    const shifted = new Date(Date.parse(t + ":00Z") - startHour * 3_600_000);
    const date = iso(shifted);
    out.set(date, (out.get(date) ?? 0) + v);
    count.set(date, (count.get(date) ?? 0) + 1);
  });
  for (const [d, c] of count) if (c < 20) out.delete(d); // incomplete day
  return out;
}

function scoreModel(id: string, name: string, forecast: Map<string, number>, measured: Map<string, number>, dates: string[]): ModelScore {
  let days = 0, hits = 0, misses = 0, falseAlarms = 0, err = 0, rainy = 0;
  for (const d of dates) {
    const f = forecast.get(d);
    if (f === undefined) continue;
    const m = measured.get(d) ?? 0;
    days++;
    const fw = f >= WET, mw = m >= WET;
    if (fw && mw) hits++;
    else if (!fw && mw) misses++;
    else if (fw && !mw) falseAlarms++;
    if (mw) {
      rainy++;
      err += Math.abs(f - m);
    }
  }
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  return {
    id,
    name,
    days,
    hits,
    misses,
    falseAlarms,
    score: pct(hits, hits + misses + falseAlarms),
    detected: pct(hits, hits + misses),
    error: rainy ? Math.round((err / rainy) * 10) / 10 : 0,
  };
}

async function compute(): Promise<Accuracy | null> {
  const to = addDays(iso(new Date()), -2); // the archive lags a day or so
  const url =
    "https://historical-forecast-api.open-meteo.com/v1/forecast" +
    `?latitude=${LAT}&longitude=${LON}&hourly=precipitation` +
    `&models=${MODELS.map((m) => m.id).join(",")}` +
    `&start_date=${addDays(FROM, -1)}&end_date=${addDays(to, 1)}&timezone=Asia%2FJerusalem`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { hourly?: Hourly };
  if (!json.hourly?.time?.length) return null;

  const measured = new Map<string, number>();
  for (const d of await getDays()) if (d.date >= FROM && d.date <= to) measured.set(d.date, d.mm);

  const dates: string[] = [];
  for (let d = FROM; d <= to; d = addDays(d, 1)) if (RAIN_MONTHS.has(Number(d.slice(5, 7)))) dates.push(d);

  // Pick the gauge window with the best total score across the models.
  let best: { w: (typeof WINDOWS)[number]; models: ModelScore[]; total: number } | null = null;
  for (const w of WINDOWS) {
    const models = MODELS.map((m) => scoreModel(m.id, m.name, dailyTotals(json.hourly!, m.id, w.start), measured, dates)).filter(
      (s) => s.days >= MIN_DAYS,
    );
    const total = models.reduce((n, s) => n + s.score, 0) / Math.max(1, models.length);
    if (!best || total > best.total) best = { w, models, total };
  }
  if (!best || !best.models.length) return null;

  return {
    models: best.models.sort((a, b) => b.score - a.score || a.error - b.error),
    from: FROM,
    to,
    rainDays: dates.filter((d) => (measured.get(d) ?? 0) >= WET).length,
    window: best.w.label,
  };
}

// A failure throws inside the cache, so it isn't kept for a day; callers just get null.
const cached = unstable_cache(
  async () => {
    const a = await compute();
    if (!a) throw new Error("no accuracy data");
    return a;
  },
  ["rain-accuracy-v2"],
  { revalidate: 86_400, tags: ["rain-accuracy"] },
);

export async function getAccuracy(): Promise<Accuracy | null> {
  try {
    return await cached();
  } catch {
    return null;
  }
}
