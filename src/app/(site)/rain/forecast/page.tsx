import { Suspense } from "react";
import { Card, Page } from "@/modules/rain/ui";
import { Forecast } from "@/modules/rain/Forecast";
import { RadarMap } from "@/modules/rain/RadarMap";

export const metadata = { title: "תחזית ומכ\"ם – משקעים" };

export default function ForecastPage() {
  return (
    <Page active="/rain/forecast">
      <Suspense fallback={<Card className="h-40 animate-pulse">{null}</Card>}>
        <Forecast />
      </Suspense>

      <Card>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="shrink-0 text-lg font-bold">מכ&quot;ם גשם</h2>
          <span className="text-end text-sm text-muted">השעתיים האחרונות · הקיבוץ מסומן בכתום</span>
        </div>
        <RadarMap />
      </Card>
    </Page>
  );
}
