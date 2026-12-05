import Link from "next/link";
import { Card, Page } from "@/modules/rain/ui";
import { getAccuracy } from "@/modules/rain/accuracy";
import { formatDate, formatMm } from "@/modules/rain/seasons";
import { CARD_SIZE, getForecast } from "@/modules/rain/forecast";

export const metadata = { title: "איזה מודל הכי מדויק – משקעים" };

export default async function ModelsPage() {
  const acc = await getAccuracy();
  // Which models the daily card uses right now (the best ones that currently have a forecast).
  const f = acc ? await getForecast(acc.models.map((m) => m.id)) : null;
  const inCard = new Set(f?.days[0]?.models.map((m) => m.id) ?? []);
  const available = new Set(f?.available ?? []);

  return (
    <Page active="/rain/models">
      <Card>
        <h2 className="text-2xl font-bold">איזה מודל חיזוי הכי מדויק אצלנו?</h2>
        <p className="mt-2">
          השווינו את התחזיות של כל מודל לגשם שנמדד בפועל בניר אליהו. כל מודל נבדק על התחזית הקצרה שלו לאותו היום, בחודשי
          הגשם (ספטמבר–מאי). יום גשם = לפחות 1 מ&quot;מ.
        </p>
        {acc && (
          <p className="mt-2 text-muted">
            נבדק מ-{formatDate(acc.from)} עד {formatDate(acc.to)}, {acc.rainDays} ימי גשם. המדידה בתחנה הותאמה ל{acc.window}.
          </p>
        )}
      </Card>

      {!acc ? (
        <Card>
          <p className="text-muted">הנתונים לא זמינים כרגע. ננסה שוב מאוחר יותר.</p>
        </Card>
      ) : (
        <>
          {acc.models.map((m, i) => (
            <Card key={m.id} className={i === 0 ? "ring-2 ring-rain" : ""}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-xl font-bold">
                  {i + 1}. {m.name}
                </h3>
                <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                  {i === 0 && <span className="rounded-full bg-rain px-3 py-1 text-sm font-semibold text-white">הכי מדויק</span>}
                  {inCard.has(m.id) && (
                    <span className="rounded-full bg-sky px-3 py-1 text-sm font-semibold text-rain-deep">בתחזית היומית</span>
                  )}
                  {f && !available.has(m.id) && (
                    <span className="rounded-full bg-line px-3 py-1 text-sm font-semibold text-muted">אין לו תחזית כרגע</span>
                  )}
                </span>
              </div>
              <p className="mt-2 text-4xl font-bold tabular-nums text-rain-deep">{m.score}%</p>
              <p className="text-muted">ציון דיוק · נבדק על {m.days} ימים</p>
              <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-xl bg-sky px-3 py-2">
                  <dt className="text-sm text-muted">זיהה מראש</dt>
                  <dd className="font-semibold">
                    {m.detected}% מימי הגשם ({m.hits} מתוך {m.hits + m.misses})
                  </dd>
                </div>
                <div className="rounded-xl bg-sky px-3 py-2">
                  <dt className="text-sm text-muted">התרעות שווא</dt>
                  <dd className="font-semibold">{m.falseAlarms} ימים שצפה גשם ולא ירד</dd>
                </div>
                <div className="rounded-xl bg-sky px-3 py-2">
                  <dt className="text-sm text-muted">טעות ממוצעת בכמות</dt>
                  <dd className="font-semibold">
                    {formatMm(m.error)} מ&quot;מ ביום גשם
                  </dd>
                </div>
              </dl>
            </Card>
          ))}

          <Card>
            <h3 className="text-lg font-bold">איך זה עובד</h3>
            <p className="mt-1">
              {CARD_SIZE} המודלים המובילים בדירוג שיש להם תחזית כרגע הם אלה שקובעים את התחזית היומית בעמוד הראשי, והדירוג
              מתעדכן כל יום. מודלים
              חדשים יותר (כמו מודלי ה-AI) נבדקו על פחות ימים, כי הארכיון שלהם מתחיל מאוחר יותר.
            </p>
            <h3 className="mt-3 text-lg font-bold">איך מחושב ציון הדיוק</h3>
            <p className="mt-1">
              מכל הימים שבהם ירד גשם או שהמודל צפה גשם, בכמה אחוזים צדק המודל (צפה גשם וגם ירד). ימים יבשים שכולם צפו
              כיבשים לא נספרים, אחרת כל מודל היה נראה מצוין רוב השנה.
            </p>
          </Card>
        </>
      )}

      <Link href="/rain/forecast" className="self-start text-rain underline-offset-4 hover:underline">
        חזרה לתחזית
      </Link>
    </Page>
  );
}
