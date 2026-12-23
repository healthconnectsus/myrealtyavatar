// Saves a copy of the public market series, used only when FRED can't be reached. Run by hand: node scripts/market-snapshot.mjs
import { readFileSync, writeFileSync } from "node:fs";
const ids = [...readFileSync("src/lib/market.ts", "utf8").matchAll(/\{ id: "(\w+)"/g)].map((m) => m[1]);
const jobs = [["MORTGAGE30US", "2021-12-01"], ["MORTGAGE15US", "2021-12-01"], ["CUSR0000SEHA", "2021-01-01"]];
for (const id of ids) {
  for (const name of ["MEDLISPRI", "MEDLISPRIPERSQUFEE", "MEDDAYONMAR", "ACTLISCOU", "PRIREDCOU"]) jobs.push([name + id, "2021-11-01"]);
  jobs.push([id === "US" ? "USSTHPI" : `ATNHPIUS${id}Q`, "2019-01-01"]);
}
const out = {};
const missing = [];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = jobs.pop()); ) {
    const [id, from] = job;
    const response = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${from}`);
    if (!response.ok) { missing.push(`${id} ${response.status}`); continue; }
    out[id] = (await response.text()).trim().split("\n").slice(1).map((row) => row.trim().split(",")).filter(([, value]) => value && Number.isFinite(Number(value))).map(([date, value]) => [date, Number(value)]);
  }
}));
writeFileSync("src/lib/market-snapshot.json", JSON.stringify(Object.fromEntries(Object.entries(out).sort())));
console.log(Object.keys(out).length, "series saved; not published:", missing.join(", "));
