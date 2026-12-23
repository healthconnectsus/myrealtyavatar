import type { Hold, Must } from "./desk-types";

/** Plain arithmetic, so that every step can be shown to the person who decides. */
export type Inputs = { seller: boolean; price: number; sqft: number; payoff: number; limit: number; down: number; rate: number; musts: Must[]; perFoot: number[] };
export const FEES = 0.065; // 5% commission and 1.5% closing costs, the same example as on the Numbers page

const middle = (list: number[]) => {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};
const factor = (rate: number) => {
  const month = rate / 1200;
  return month ? month / (1 - (1 + month) ** -360) : 1 / 360;
};
/** Buyers never round up past their limit, sellers never down. */
const round = (value: number, seller: boolean) => (seller ? Math.ceil(value / 1000) : Math.floor(value / 1000)) * 1000;

/** The highest price a payment allows, or the lowest price that leaves the take-home a seller needs. */
export const moneyLine = (x: Pick<Inputs, "seller" | "payoff" | "limit" | "down" | "rate">) =>
  x.limit <= 0 ? null : round(x.seller ? (x.limit + x.payoff) / (1 - FEES) : x.down >= 100 ? 999_999_000 : x.limit / factor(x.rate) / (1 - x.down / 100), x.seller);
export const homesLine = (x: Pick<Inputs, "seller" | "sqft" | "perFoot">) => (x.perFoot.length < 2 ? null : round(middle(x.perFoot) * x.sqft, x.seller));

export type Verdict = { line: number | null; money: number | null; homes: number | null; hold: Hold; answer: "yes" | "no" | "never" | "open"; missed: Must[]; unsure: Must[] };

export function decide(x: Inputs): Verdict {
  const money = moneyLine(x), homes = homesLine(x);
  const missed = x.musts.filter((must) => must.met === false), unsure = x.musts.filter((must) => must.met === null);
  // A buyer stops at the lower of the two. A seller only has a floor: what similar homes ask tells whether it is within reach.
  const line = x.seller || homes === null ? money : money === null ? null : Math.min(money, homes);
  const hold: Hold = missed.length ? "must" : line === null || unsure.length ? "open" : line === money ? "money" : "homes";
  const reached = line !== null && (x.seller ? x.price >= line : x.price <= line);
  return { line, money, homes, hold, missed, unsure, answer: missed.length ? "never" : line === null || unsure.length ? "open" : reached ? "yes" : "no" };
}

/** How far the line moves when one thing changes. Only changes that really move it are returned. */
export function levers(x: Inputs) {
  const now = decide(x).line;
  if (now === null) return [];
  const tries: [string, Partial<Inputs>][] = x.seller
    ? [["You could live with $10,000 less", { limit: Math.max(1, x.limit - 10000) }], ["You pay $10,000 off the mortgage first", { payoff: Math.max(0, x.payoff - 10000) }]]
    : [["The rate falls half a point", { rate: Math.max(0.5, x.rate - 0.5) }], ["The rate rises half a point", { rate: x.rate + 0.5 }], ["You put 5% more down", { down: Math.min(95, x.down + 5) }], ["You pay $250 more a month", { limit: x.limit + 250 }]];
  return tries.map(([name, change]) => ({ name, by: (decide({ ...x, ...change }).line ?? now) - now })).filter((item) => item.by !== 0);
}
