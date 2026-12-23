import { areas } from "@/lib/market";
import { readMarket } from "@/lib/market-data";

/** Public market figures for one area. Nothing about the visitor's home is sent or stored. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("area") ?? "US";
  if (!areas.some((area) => area.id === id)) return Response.json({ error: "Unknown area." }, { status: 404 });
  return Response.json(await readMarket(id), { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" } });
}
