import { getAccuracy } from "@/modules/rain/accuracy";
import { CARD_SIZE, DEFAULT_CARD, getForecast } from "@/modules/rain/forecast";

// The forecast exactly as the card shows it: the top models of the ranking (for checking; cached an hour).
export async function GET() {
  const acc = await getAccuracy();
  const ids = acc ? acc.models.slice(0, CARD_SIZE).map((m) => m.id) : DEFAULT_CARD;
  return Response.json(await getForecast(ids));
}
