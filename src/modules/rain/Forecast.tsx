import Link from "next/link";
import { Card } from "@/modules/rain/ui";
import { getAccuracy } from "@/modules/rain/accuracy";
import { formatMm } from "@/modules/rain/seasons";
import { DEFAULT_CARD, MODELS, getForecast, type ForecastDay, type Verdict } from "@/modules/rain/forecast";

const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const weekday = (date: string) =>
  WEEKDAYS[new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10))).getUTCDay()];

const VERDICT: Record<Verdict, { text: string; short: string; tone: string; dot: string }> = {
  rain: { text: "צפוי גשם", short: "גשם", tone: "text-rain-deep", dot: "bg-rain" },
  maybe: { text: "ייתכן גשם", short: "ייתכן", tone: "text-rain", dot: "bg-drop" },
  low: { text: "סיכוי נמוך לגשם", short: "נמוך", tone: "text-muted", dot: "bg-drop/40" },
  dry: { text: "לא צפוי גשם", short: "יבש", tone: "text-muted", dot: "bg-line" },
  unknown: { text: "אין כרגע נתוני תחזית", short: "—", tone: "text-muted", dot: "bg-line" },
};

// "כ-4.5 מ"מ (0.6–9.8)": the middle forecast, and the spread between the models.
// When some models forecast almost nothing: "עד 1.6 מ"מ".
function Amount({ d, short = false }: { d: ForecastDay; short?: boolean }) {
  if (d.high < 0.2) return <>ללא כמות משמעותית</>;
  const ltr = (t: string) => (
    <span dir="ltr" className="tabular-nums">
      {t}
    </span>
  );
  if (d.low < 0.2) return <>עד {ltr(formatMm(d.high))} מ&quot;מ</>;
  if (short || d.low === d.high) return <>כ-{ltr(formatMm(d.median))} מ&quot;מ</>;
  return (
    <>
      כ-{ltr(formatMm(d.median))} מ&quot;מ ({ltr(`${formatMm(d.low)}–${formatMm(d.high)}`)})
    </>
  );
}

function hourNowIL() {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
}

// Rain by 3-hour block for today (the median of the models); past blocks are faded.
function Blocks({ d }: { d: ForecastDay }) {
  const max = Math.max(1, ...d.blocks.map((b) => b.mm));
  const now = hourNowIL();
  return (
    <figure className="mt-5">
      <figcaption className="mb-2 text-sm font-semibold">כמה גשם צפוי בכל שעה (מ&quot;מ)</figcaption>
      <div dir="ltr" className="grid grid-cols-8 gap-1.5" aria-label="כמות גשם צפויה במילימטרים לפי שעות היום">
        {d.blocks.map((b) => {
          const past = b.from + 3 <= now;
          const current = b.from <= now && now < b.from + 3;
          return (
            <div key={b.from} className={`flex flex-col items-center ${past ? "opacity-40" : ""}`}>
              <span className="mb-1 h-5">
                {current && <span className="rounded-full bg-rain px-1.5 py-0.5 text-[0.7rem] font-semibold text-white">עכשיו</span>}
              </span>
              <span className="h-4 text-xs font-semibold tabular-nums text-rain-deep">{b.mm >= 0.1 ? formatMm(b.mm) : ""}</span>
              <div className="mt-1 flex h-16 w-full items-end border-b-2 border-line">
                {b.mm >= 0.1 && (
                  <div className="w-full rounded-t-md bg-rain" style={{ height: `${Math.max(8, (b.mm / max) * 100)}%` }} />
                )}
              </div>
              <span className="mt-1 whitespace-nowrap text-[0.7rem] tabular-nums tracking-tight text-muted">{b.from}:00</span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

// The models that forecast rain best in Nir Eliyahu (from the ranking); the default five until it's available.
async function load() {
  const acc = await getAccuracy();
  const f = await getForecast(acc ? acc.models.map((m) => m.id) : DEFAULT_CARD);
  return { acc, f };
}

// "צפוי גשם 7.4 מ"מ": the verdict and the expected amount (median of the models), same size.
function Headline({ d, size = "text-3xl" }: { d: ForecastDay; size?: string }) {
  const v = VERDICT[d.verdict];
  return (
    <p className={`flex flex-wrap items-baseline gap-x-3 font-bold ${size} ${v.tone}`}>
      <span>{v.text}</span>
      {d.high >= 0.2 && d.median >= 0.1 && (
        <span>
          <span dir="ltr" className="tabular-nums">
            {formatMm(d.median)}
          </span>{" "}
          מ&quot;מ
        </span>
      )}
    </p>
  );
}

// Short version for the rain home page: today's headline, linking to the forecast tab.
export async function ForecastTeaser() {
  const { f } = await load();
  if (!f) return null;
  const today = f.days[0];
  return (
    <Link
      href="/rain/forecast"
      className="block rounded-2xl border border-line bg-card px-5 py-4 shadow-sm transition-colors hover:bg-sky/50"
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-muted">תחזית להיום</span>
        <span className="shrink-0 font-semibold text-rain">לתחזית ולמכ&quot;ם ←</span>
      </span>
      <span className="mt-1 block">
        <Headline d={today} size="text-2xl" />
      </span>
      {today.counted > 0 && (
        <span className="mt-0.5 block text-muted">
          {today.wet} מתוך {today.counted} מודלים צופים גשם
        </span>
      )}
    </Link>
  );
}

export async function Forecast() {
  const { acc, f } = await load();
  const best = acc?.models[0]?.id;
  if (!f) {
    return (
      <Card>
        <h2 className="text-lg font-bold">תחזית להיום</h2>
        <p className="mt-1 text-muted">התחזית לא זמינה כרגע. ננסה שוב בעוד כמה דקות.</p>
      </Card>
    );
  }
  const [today, ...next] = f.days;
  const v = VERDICT[today.verdict];

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="shrink-0 text-lg font-bold">תחזית להיום</h2>
        <span className="text-end text-sm text-muted">
          לפי {today.counted} המודלים המדויקים אצלנו{acc ? ` (מתוך ${MODELS.length})` : ""}
        </span>
      </div>

      <div className="mt-2">
        <Headline d={today} />
      </div>
      {today.counted > 0 && (
        <p className="mt-1">
          {today.wet} מתוך {today.counted} מודלים צופים גשם
          {today.high >= 0.2 && (
            <>
              {" "}
              <span className="whitespace-nowrap">
                (
                <span dir="ltr" className="tabular-nums">
                  {today.low === today.high ? formatMm(today.high) : `${formatMm(today.low)}–${formatMm(today.high)}`}
                </span>{" "}
                מ&quot;מ)
              </span>
            </>
          )}
        </p>
      )}

      {today.high >= 0.2 && <Blocks d={today} />}

      <details className="mt-4 rounded-xl bg-sky/60 px-4 py-2">
        <summary className="cursor-pointer py-1 font-medium">מה צופה כל מודל</summary>
        <ul className="mt-1 divide-y divide-line">
          {today.models.map((m) => (
            <li key={m.id} className="flex items-center justify-between py-2">
              <span>
                {m.name}
                {m.id === best && <span className="ms-2 rounded-full bg-rain px-2 py-0.5 text-xs font-semibold text-white">הכי מדויק אצלנו</span>}
              </span>
              <span className="tabular-nums font-semibold text-teal">
                {m.mm === null ? "אין נתונים" : `${formatMm(m.mm)} מ"מ`}
                {m.prob !== null && <span className="ms-2 text-sm font-normal text-muted">({m.prob}%)</span>}
              </span>
            </li>
          ))}
        </ul>
      </details>

      {next.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {next.map((d) => {
            const dv = VERDICT[d.verdict];
            return (
              <div key={d.date} className="rounded-xl border border-line px-3 py-2.5 text-center">
                <p className="text-sm text-muted">יום {weekday(d.date)}</p>
                <p className={`mt-0.5 flex items-center justify-center gap-1.5 font-bold ${dv.tone}`}>
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${dv.dot}`} />
                  {dv.short}
                </p>
                <p className="mt-0.5 text-sm">{d.high >= 0.2 ? <Amount d={d} short /> : " "}</p>
              </div>
            );
          })}
        </div>
      )}

      {acc && (
        <Link
          href="/rain/models"
          className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-sky px-4 py-3 hover:bg-rain/10"
        >
          <span>
            המודל המדויק ביותר אצלנו: <b>{acc.models[0].name}</b>
          </span>
          <span className="shrink-0 font-semibold text-rain">לדירוג ←</span>
        </Link>
      )}

      <p className="mt-4 text-sm text-muted">
        תחזית, לא מדידה. מתעדכנת כל שעה. נתוני תחזית:{" "}
        <a href="https://open-meteo.com/" className="underline underline-offset-2" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
      </p>
    </Card>
  );
}
