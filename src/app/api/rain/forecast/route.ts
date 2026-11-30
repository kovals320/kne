import { getForecast } from "@/modules/rain/forecast";

// The forecast as the rain page sees it (for checking; cached an hour like the page).
export async function GET() {
  return Response.json(await getForecast());
}
