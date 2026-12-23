import "server-only";
import { query } from "./db";
import { areas, type AreaData, type Market, type Metric, type Point } from "./market";
import snapshot from "./market-snapshot.json";

/**
 * History up to the last snapshot is in market-snapshot.json. Newer figures are read from the publishers' own
 * files at most twice a day and kept in the database, so a page never waits on more than one refresh.
 */
const saved = snapshot as unknown as Record<string, Point[]>;
const metrics: Metric[] = ["price", "sqft", "days", "homes", "cuts"];
const columns: Record<Metric, string> = { price: "median_listing_price", sqft: "median_listing_price_per_square_foot", days: "median_days_on_market", homes: "active_listing_count", cuts: "price_reduced_share" };
type Row = [series: string, day: string, value: number];

/** Splits one line of CSV; a quoted field may contain commas. */
const cells = (line: string) => [...line.trim().matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]);
async function text(url: string) {
  const response = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`${response.status}`);
  return response.text();
}

const sources: Record<string, () => Promise<Row[]>> = {
  async realtor() {
    const rows: Row[] = [];
    for (const file of ["Metro", "Country"]) {
      const [head, ...lines] = (await text(`https://econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_${file}.csv`)).trim().split("\n");
      const names = cells(head);
      for (const line of lines) {
        const row = cells(line);
        const area = areas.find((item) => item.id === (file === "Country" ? "US" : row[names.indexOf("cbsa_code")]));
        const month = /^(\d{4})(\d\d)$/.exec(row[0]);
        if (!area || !month) continue;
        for (const metric of metrics) {
          const value = Number(row[names.indexOf(columns[metric])]);
          if (!(value > 0)) continue;
          rows.push([`${metric}:${area.id}`, `${month[1]}-${month[2]}-01`, value]);
          // The share of price cuts comes with its change over a year, in points, which gives last year's share too.
          const year = metric === "cuts" ? Number(row[names.indexOf("price_reduced_share_yy")] || NaN) : NaN;
          if (Number.isFinite(year)) rows.push([`cuts:${area.id}`, `${Number(month[1]) - 1}-${month[2]}-01`, value - year]);
        }
      }
    }
    return rows;
  },
  async freddie() {
    const [head, ...lines] = (await text("https://www.freddiemac.com/pmms/docs/PMMS_history.csv")).trim().split("\n");
    const names = cells(head);
    return lines.slice(-60).flatMap((line) => {
      const row = cells(line);
      const [month, day, year] = row[0].split("/");
      const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      return ([["rate30", "pmms30"], ["rate15", "pmms15"]] as const).flatMap(([name, column]) => (Number(row[names.indexOf(column)]) > 0 ? [[name, date, Number(row[names.indexOf(column)])] as Row] : []));
    });
  },
  async fhfa() {
    const lines = (await text("https://www.fhfa.gov/hpi/download/quarterly_datasets/hpi_at_metro.csv")).trim().split("\n");
    const from = new Date().getUTCFullYear() - 2;
    return lines.flatMap((line) => {
      const [, code, year, quarter, index] = cells(line);
      return Number(year) >= from && Number(index) > 0 && areas.some((area) => area.id === code) ? [[`values:${code}`, `${year}-${String(Number(quarter) * 3 - 2).padStart(2, "0")}-01`, Number(index)] as Row] : [];
    });
  },
  async bls() {
    const answer = JSON.parse(await text("https://api.bls.gov/publicAPI/v1/timeseries/data/CUSR0000SEHA"));
    return (answer.Results?.series?.[0]?.data ?? []).flatMap((item: { year: string; period: string; value: string }) => (/^M(0\d|1[0-2])$/.test(item.period) && Number(item.value) > 0 ? [["rents", `${item.year}-${item.period.slice(1)}-01`, Number(item.value)] as Row] : []));
  },
};

/** Reads the publishers again when it's time. Claiming a source first keeps two visitors from doing it at once. */
async function refresh() {
  const due = await query<{ source: string }>("update market_check set tried_at = now() where tried_at < now() - interval '12 hours' returning source");
  await Promise.all(due.map(async ({ source }) => {
    try {
      const rows = await sources[source]();
      if (!rows.length) throw new Error("nothing to read");
      await query(
        `insert into market_point (series, day, value) select * from unnest($1::text[], $2::date[], $3::float8[])
         on conflict (series, day) do update set value = excluded.value`,
        [rows.map((row) => row[0]), rows.map((row) => row[1]), rows.map((row) => row[2])],
      );
      await query("update market_check set worked_at = now() where source = $1", [source]);
    } catch (problem) {
      console.error("market refresh failed", source, (problem as Error).message, (problem as Error).cause ?? "");
      await query("update market_check set tried_at = now() - interval '11 hours' where source = $1", [source]); // try again in an hour
    }
  }));
}

/** Quarterly value indexes stop for some areas; an old one would mislead. */
const fresh = (points: Point[]) => (points.length && Date.now() - +new Date(points.at(-1)![0]) < 330 * 864e5 ? points : []);

export async function readMarket(id: string): Promise<Market> {
  const area = areas.find((item) => item.id === id) ?? areas[0];
  const wanted = [...metrics.map((metric) => `${metric}:${area.id}`), `values:${area.id}`, "rate30", "rate15", "rents"];
  let rows: { series: string; day: string; value: number }[] = [];
  let live = false;
  try {
    await refresh();
    rows = await query("select series, day::text as day, value from market_point where series = any($1)", [wanted]);
    const [check] = await query<{ ok: boolean }>("select bool_and(worked_at > now() - interval '3 days') as ok from market_check where source in ('realtor', 'freddie')");
    live = !!check?.ok;
  } catch (problem) {
    console.error("market figures from the saved copy", (problem as Error).message);
  }
  const all = (name: string): Point[] => {
    const points = new Map(saved[name] ?? []);
    for (const row of rows) if (row.series === name) points.set(row.day, row.value);
    return [...points].sort(([a], [b]) => (a < b ? -1 : 1));
  };
  const series = Object.fromEntries(metrics.map((metric) => [metric, all(`${metric}:${area.id}`)])) as AreaData["series"];
  return { area: { id: area.id, name: area.name, series, values: fresh(all(`values:${area.id}`)) }, national: { rate30: all("rate30"), rate15: all("rate15"), rents: all("rents") }, live };
}
