import "server-only";
import { areas, type AreaData, type Market, type Metric, type Point } from "./market";
import snapshot from "./market-snapshot.json";

/** Public series published by FRED, the data service of the Federal Reserve Bank of St. Louis. */
const metrics: Record<Metric, string> = { price: "MEDLISPRI", sqft: "MEDLISPRIPERSQUFEE", days: "MEDDAYONMAR", homes: "ACTLISCOU", cuts: "PRIREDCOU" };
const saved = snapshot as unknown as Record<string, Point[]>;

async function series(id: string, from: string): Promise<{ points: Point[]; live: boolean }> {
  try {
    const response = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${from}`, { next: { revalidate: 43200 }, signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error(`${id} ${response.status}`);
    const points = (await response.text()).trim().split("\n").slice(1).flatMap((row) => {
      const [date, value] = row.trim().split(",");
      return /^\d{4}-\d\d-\d\d$/.test(date) && value && Number.isFinite(Number(value)) ? [[date, Number(value)] as Point] : [];
    });
    if (points.length < 2) throw new Error(`${id} is empty`);
    return { points, live: true };
  } catch (problem) {
    if (!(saved[id])) return { points: [], live: true }; // not published for this area
    console.warn("market series from the saved copy", (problem as Error).message);
    return { points: saved[id], live: false };
  }
}

/** Quarterly value indexes stop for some areas; an old one would mislead. */
const fresh = (points: Point[]) => (points.length && Date.now() - +new Date(points.at(-1)![0]) < 330 * 864e5 ? points : []);

export async function readMarket(id: string): Promise<Market> {
  const area = areas.find((item) => item.id === id) ?? areas[0];
  const names = Object.keys(metrics) as Metric[];
  const [values, rate30, rate15, rents, ...found] = await Promise.all([
    series(area.id === "US" ? "USSTHPI" : `ATNHPIUS${area.id}Q`, "2019-01-01"),
    series("MORTGAGE30US", "2021-12-01"),
    series("MORTGAGE15US", "2021-12-01"),
    series("CUSR0000SEHA", "2021-01-01"),
    ...names.map((name) => series(metrics[name] + area.id, "2021-11-01")),
  ]);
  const data: AreaData = { id: area.id, name: area.name, series: Object.fromEntries(names.map((name, i) => [name, found[i].points])) as AreaData["series"], values: fresh(values.points) };
  return { area: data, national: { rate30: rate30.points, rate15: rate15.points, rents: rents.points }, live: [values, rate30, rate15, rents, ...found].every((item) => item.live) };
}
