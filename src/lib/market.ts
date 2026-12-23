/** Market figures that are safe to use in the browser: types, areas and the arithmetic. Fetching is in market-data.ts. */
export type Point = [date: string, value: number];
export type Metric = "price" | "sqft" | "days" | "homes" | "cuts";
export type AreaData = { id: string; name: string; series: Record<Metric, Point[]>; values: Point[] };
export type National = { rate30: Point[]; rate15: Point[]; rents: Point[] };
export type Market = { area: AreaData; national: National; live: boolean };

/** Metro areas by federal area code, with the other cities named in the official title. */
export const areas: { id: string; name: string; also?: string }[] = [
  { id: "US", name: "United States" },
  { id: "12060", name: "Atlanta, GA", also: "Sandy Springs, Roswell" },
  { id: "12420", name: "Austin, TX", also: "Round Rock" },
  { id: "12580", name: "Baltimore, MD", also: "Columbia, Towson" },
  { id: "14460", name: "Boston, MA", also: "Cambridge, Newton" },
  { id: "16740", name: "Charlotte, NC", also: "Concord, Gastonia" },
  { id: "16980", name: "Chicago, IL", also: "Naperville, Elgin" },
  { id: "17140", name: "Cincinnati, OH" },
  { id: "18140", name: "Columbus, OH" },
  { id: "19100", name: "Dallas, TX", also: "Fort Worth, Arlington" },
  { id: "19740", name: "Denver, CO", also: "Aurora, Lakewood, Centennial" },
  { id: "19820", name: "Detroit, MI", also: "Warren, Dearborn" },
  { id: "26420", name: "Houston, TX", also: "The Woodlands, Sugar Land, Pasadena" },
  { id: "28140", name: "Kansas City, MO" },
  { id: "29820", name: "Las Vegas, NV", also: "Henderson, Paradise" },
  { id: "31080", name: "Los Angeles, CA", also: "Long Beach, Anaheim" },
  { id: "33100", name: "Miami, FL", also: "Fort Lauderdale, West Palm Beach" },
  { id: "33460", name: "Minneapolis, MN", also: "St. Paul, Bloomington" },
  { id: "34980", name: "Nashville, TN", also: "Murfreesboro, Franklin" },
  { id: "35620", name: "New York, NY" },
  { id: "36740", name: "Orlando, FL", also: "Kissimmee, Sanford" },
  { id: "37980", name: "Philadelphia, PA" },
  { id: "38060", name: "Phoenix, AZ", also: "Mesa, Scottsdale, Chandler" },
  { id: "38300", name: "Pittsburgh, PA" },
  { id: "38900", name: "Portland, OR" },
  { id: "40900", name: "Sacramento, CA", also: "Roseville, Folsom" },
  { id: "41700", name: "San Antonio, TX", also: "New Braunfels" },
  { id: "41740", name: "San Diego, CA", also: "Carlsbad, Chula Vista" },
  { id: "41860", name: "San Francisco, CA", also: "Oakland, Berkeley, Hayward, Fremont" },
  { id: "42660", name: "Seattle, WA", also: "Tacoma, Bellevue" },
  { id: "41180", name: "St. Louis, MO" },
  { id: "45300", name: "Tampa, FL", also: "St. Petersburg, Clearwater" },
  { id: "47900", name: "Washington, DC", also: "Arlington, Alexandria" },
];

/** The metro a "City, ST ZIP" belongs to, or the whole country when it isn't one we know. */
export function areaFor(city: string) {
  const [, town = "", state = ""] = /^\s*([^,]+),?\s+([A-Za-z]{2})\b/.exec(city) ?? [];
  const same = (name: string) => name.trim().toLowerCase() === town.trim().toLowerCase();
  const found = areas.find((area) => {
    const [main, home] = area.name.split(", ");
    return home === state.toUpperCase() && [main, ...(area.also?.split(",") ?? [])].some(same);
  });
  return found?.id ?? "US";
}

export const last = (points: Point[]) => points.at(-1);
const before = (points: Point[], months: number) => {
  const end = last(points);
  if (!end) return;
  const target = new Date(`${end[0]}T12:00:00Z`);
  target.setUTCMonth(target.getUTCMonth() - months);
  const found = points.findLast(([date]) => new Date(`${date}T12:00:00Z`) <= target);
  return found && +target - +new Date(`${found[0]}T12:00:00Z`) < 100 * 864e5 ? found : undefined;
};
/** Relative change over a number of months, such as −0.03. */
export const change = (points: Point[], months = 12) => {
  const [now, then] = [last(points), before(points, months)];
  return now && then ? now[1] / then[1] - 1 : undefined;
};
export const valueBefore = (points: Point[], months = 12) => before(points, months)?.[1];
/** Share of homes for sale that cut their price in the month. */
export const cutShare = (area: AreaData): Point[] => {
  const homes = new Map(area.series.homes);
  return area.series.cuts.flatMap(([date, cuts]) => (homes.get(date) ? [[date, cuts / homes.get(date)!] as Point] : []));
};

export const percent = (value: number, digits = 1) => `${Math.abs(value * 100).toFixed(digits).replace(/\.0$/, "")}%`;
export const monthName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Which side has more room right now. Each sign counts once, and the page shows them all. */
export function leaning(area: AreaData) {
  const signs: { text: string; to: "buyers" | "sellers" | "neither" }[] = [];
  const sign = (text: string, value: number, edge: number) => signs.push({ text, to: value > edge ? "buyers" : value < -edge ? "sellers" : "neither" });
  const move = (value: number, more: string, less: string, same: string) => (Math.abs(value) < 0.005 ? same : `${value > 0 ? more : less} ${percent(value, 0)}`);
  const days = last(area.series.days);
  const daysThen = valueBefore(area.series.days);
  if (days && daysThen) sign(`Homes take ${days[1]} days, ${days[1] === daysThen ? "the same as" : `${Math.abs(days[1] - daysThen)} ${days[1] > daysThen ? "more" : "fewer"} than`} a year ago`, days[1] / daysThen - 1, 0.03);
  const homes = change(area.series.homes);
  if (homes !== undefined) sign(move(homes, "Homes for sale are up", "Homes for sale are down", "Homes for sale are level with last year"), homes, 0.03);
  const cuts = cutShare(area);
  const cutNow = last(cuts);
  if (cutNow) sign(`${percent(cutNow[1], 0)} of homes for sale cut their price that month`, cutNow[1] - 0.3, 0.05);
  const price = change(area.series.sqft);
  if (price !== undefined) sign(move(price, "Asking prices per square foot are up", "Asking prices per square foot are down", "Asking prices per square foot are flat"), -price, 0.01);
  const score = signs.reduce((sum, item) => sum + (item.to === "buyers" ? 1 : item.to === "sellers" ? -1 : 0), 0);
  return { signs, side: score >= 2 ? ("buyers" as const) : score <= -2 ? ("sellers" as const) : ("neither" as const) };
}

/** Made-up sales near the made-up sample home. They are always labelled as samples. */
export const sampleSales = [
  { street: "Sample home A", sqft: 3180, beds: 4, price: 1198000, when: "3 weeks ago", note: "Same size, older kitchen" },
  { street: "Sample home B", sqft: 3410, beds: 4, price: 1305000, when: "6 weeks ago", note: "Finished basement" },
  { street: "Sample home C", sqft: 2960, beds: 4, price: 1129000, when: "2 months ago", note: "Smaller lot, new roof" },
];
export const saleRate = () => [...sampleSales].map((sale) => sale.price / sale.sqft).sort((a, b) => a - b)[1];

/** Cost of owning against renting after some years. Everything it assumes is shown next to the result. */
export const assumed = { down: 0.2, buying: 0.02, selling: 0.07, running: 0.02, rentGrowth: 0.03, savings: 0.04 };
export function rentOrBuy({ price, rent, years, growth, rate }: { price: number; rent: number; years: number; growth: number; rate: number }) {
  const loan = price * (1 - assumed.down);
  const month = rate / 1200;
  const pay = month ? (loan * month) / (1 - (1 + month) ** -360) : loan / 360;
  let owed = loan;
  let saved = price * (assumed.down + assumed.buying); // the renter keeps this, and any monthly difference
  for (let i = 0; i < years * 12; i++) {
    const year = Math.floor(i / 12);
    const own = pay + (price * (1 + growth) ** year * assumed.running) / 12;
    const paid = rent * (1 + assumed.rentGrowth) ** year;
    owed = owed * (1 + month) - pay;
    saved = saved * (1 + assumed.savings / 12) + (own - paid);
  }
  const kept = price * (1 + growth) ** years * (1 - assumed.selling) - owed;
  return { monthly: pay + (price * assumed.running) / 12, ahead: kept - saved };
}
