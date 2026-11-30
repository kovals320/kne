import { getAccuracy } from "@/modules/rain/accuracy";

// The model scores as the page sees them (for checking; recomputed once a day).
export async function GET() {
  return Response.json(await getAccuracy());
}
