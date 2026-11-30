// Rain forecast for Nir Eliyahu from several weather models (Open-Meteo, free, no key, CC BY 4.0).
// One request asks every model at once; the answer is cached for an hour.

export const LAT = 32.1967;
export const LON = 34.9498;

// Every model that covers Israel. All are scored on /rain/models; the daily card uses the CARD_SIZE best of them.
export const MODELS = [
  { id: "ecmwf_ifs025", name: "אירופי (ECMWF)" },
  { id: "gfs_seamless", name: "אמריקאי (GFS)" },
  { id: "icon_seamless", name: "גרמני (ICON)" },
  { id: "meteofrance_seamless", name: "צרפתי (Météo-France)" },
  { id: "ukmo_seamless", name: "בריטי (UK Met Office)" },
  { id: "ecmwf_aifs025_single", name: "אירופי AI (ECMWF AIFS)" },
  { id: "gfs_graphcast025", name: "גוגל AI (GraphCast)" },
  { id: "gem_seamless", name: "קנדי (GEM)" },
  { id: "jma_seamless", name: "יפני (JMA)" },
  { id: "kma_seamless", name: "קוריאני (KMA)" },
  { id: "cma_grapes_global", name: "סיני (CMA)" },
] as const;

export const CARD_SIZE = 5;
// Used for the card until the ranking is available.
export const DEFAULT_CARD = ["ecmwf_ifs025", "gfs_seamless", "icon_seamless", "meteofrance_seamless", "ukmo_seamless"];

export const DAYS = 4; // today + 3
const WET = 1; // mm in a day that counts as "this model forecasts rain"
const TRACE = 0.2; // below this a model is "dry"

export type ModelDay = { id: string; name: string; mm: number | null; prob: number | null };
export type Verdict = "rain" | "maybe" | "low" | "dry" | "unknown";
export type ForecastDay = {
  date: string; // YYYY-MM-DD, Israel time
  models: ModelDay[]; // every model, mm null when it has no data for this day
  wet: number; // models with >= WET mm
  counted: number; // models with data
  low: number; // smallest forecast amount
  high: number; // largest
  median: number;
  verdict: Verdict;
  blocks: { from: number; mm: number }[]; // 3-hour blocks (median across models), today only
};
export type Forecast = { days: ForecastDay[]; updated: string; available: string[] }; // available = models with a forecast now

const URL_ =
  "https://api.open-meteo.com/v1/forecast" +
  `?latitude=${LAT}&longitude=${LON}` +
  "&hourly=precipitation&daily=precipitation_sum,precipitation_probability_max" +
  `&models=${MODELS.map((m) => m.id).join(",")}` +
  `&timezone=Asia%2FJerusalem&forecast_days=${DAYS}`;

const round1 = (n: number) => Math.round(n * 10) / 10;
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function verdictOf(wet: number, counted: number, high: number): Verdict {
  if (!counted) return "unknown";
  const share = wet / counted;
  if (share >= 0.6) return "rain";
  if (share >= 0.3) return "maybe";
  if (high >= TRACE) return "low";
  return "dry";
}

type Raw = {
  daily?: Record<string, (number | null)[] | string[]>;
  hourly?: Record<string, (number | null)[] | string[]>;
};

// With several models Open-Meteo names each series "<variable>_<model>".
const series = (block: Raw["daily"], v: string, model: string) =>
  (block?.[`${v}_${model}`] as (number | null)[] | undefined) ?? undefined;

// ids = models in order of preference (the ranking); the first CARD_SIZE that have a forecast right now are used.
export function shape(raw: Raw, ids: string[] = DEFAULT_CARD): Forecast {
  const hasData = (id: string) =>
    (series(raw.daily, "precipitation_sum", id) ?? []).some((v) => typeof v === "number");
  const chosen = ids
    .map((id) => MODELS.find((m) => m.id === id))
    .filter((m): m is (typeof MODELS)[number] => !!m && hasData(m.id))
    .slice(0, CARD_SIZE);
  const dates = (raw.daily?.time as string[] | undefined) ?? [];
  const hours = (raw.hourly?.time as string[] | undefined) ?? [];

  const days: ForecastDay[] = dates.map((date, i) => {
    const models: ModelDay[] = chosen.map((m) => {
      const mm = series(raw.daily, "precipitation_sum", m.id)?.[i];
      const prob = series(raw.daily, "precipitation_probability_max", m.id)?.[i];
      return { id: m.id, name: m.name, mm: typeof mm === "number" ? round1(mm) : null, prob: typeof prob === "number" ? prob : null };
    });
    const amounts = models.map((m) => m.mm).filter((x): x is number => x !== null);
    const wet = amounts.filter((x) => x >= WET).length;
    const high = amounts.length ? Math.max(...amounts) : 0;

    // Hourly amounts of this day, summed into 3-hour blocks per model, then the median across models.
    const blocks: { from: number; mm: number }[] = [];
    if (i === 0) {
      for (let from = 0; from < 24; from += 3) {
        const perModel = chosen.map((m) => {
          const h = series(raw.hourly, "precipitation", m.id);
          if (!h) return null;
          let total = 0;
          let any = false;
          hours.forEach((t, k) => {
            if (t.slice(0, 10) !== date) return;
            const hr = Number(t.slice(11, 13));
            if (hr >= from && hr < from + 3 && typeof h[k] === "number") {
              total += h[k] as number;
              any = true;
            }
          });
          return any ? total : null;
        }).filter((x): x is number => x !== null);
        blocks.push({ from, mm: round1(median(perModel)) });
      }
    }

    return {
      date,
      models,
      wet,
      counted: amounts.length,
      low: amounts.length ? Math.min(...amounts) : 0,
      high,
      median: round1(median(amounts)),
      verdict: verdictOf(wet, amounts.length, high),
      blocks,
    };
  });

  return { days, updated: new Date().toISOString(), available: MODELS.map((m) => m.id).filter(hasData) };
}

export async function getForecast(ids: string[] = DEFAULT_CARD): Promise<Forecast | null> {
  try {
    // Local testing without network: a saved Open-Meteo answer.
    if (process.env.RAIN_FORECAST_FIXTURE) {
      const fs = await import("node:fs/promises");
      return shape(JSON.parse(await fs.readFile(process.env.RAIN_FORECAST_FIXTURE, "utf8")), ids);
    }
    const res = await fetch(URL_, { next: { revalidate: 3600, tags: ["rain-forecast"] } });
    if (!res.ok) return null;
    const f = shape(await res.json(), ids);
    return f.days.length ? f : null;
  } catch {
    return null;
  }
}
