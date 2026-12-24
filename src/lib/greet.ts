import type { LineKey } from "./advisors";
import { exampleRent, yearsToBeatRent } from "./decide";
import { areas, change, last, leaning, percent, valueBefore, type Market } from "./market";
import { money, payment, SAMPLE_RATE, short, takeHome } from "./money";
import type { Mode } from "./types";

export type Side = "buy" | "sell" | "both" | "think";
export type Worry = "afford" | "time" | "rent" | "offer" | "keep" | "fix" | "list";
export type Step = "hello" | "back" | "where" | "price" | "worry" | "answer" | "talk" | "check" | "report";
/** What a visitor told us. It stays in their own browser until they walk in. */
export type Visit = { side?: Side; area?: string; price?: number; owe?: number; sqft?: number; rent?: number; worry?: Worry };

export const modeOf = (side?: Side): Mode => (side === "sell" || side === "both" ? "seller" : "buyer");
export const sides: [Side, string][] = [["buy", "I’m buying"], ["sell", "I’m selling"], ["both", "I’m doing both"], ["think", "I’m not sure yet"]];
export const sideNames: Record<Side, string> = { buy: "Buying", sell: "Selling", both: "Selling and buying", think: "Not sure yet" };

/** What each worry is called, and the question it becomes in the demo home. */
export const worries: Record<Mode, [Worry, string, string][]> = {
  buyer: [
    ["afford", "What it costs a month", "What would it cost a month?"],
    ["time", "Whether now is a good time", "Is it a buyer’s market?"],
    ["offer", "What to offer", "What should we offer?"],
    ["rent", "Renting or buying", "Should we rent or buy?"],
  ],
  seller: [
    ["keep", "What I’d keep", "What would I take home?"],
    ["time", "Whether now is a good time", "Is it a seller’s market?"],
    ["list", "What price to ask", "What should we list it for?"],
    ["fix", "What to fix first", "What is worth fixing before we sell?"],
  ],
};
export const worryOf = (visit: Visit) => worries[modeOf(visit.side)].find(([id]) => id === visit.worry);

export function lineFor(step: Step, side?: Side): LineKey {
  const seller = modeOf(side) === "seller";
  if (step === "back") return "g_back";
  if (step === "where") return side === "sell" ? "g_sell" : side === "both" ? "g_both" : side === "think" ? "g_think" : "g_buy";
  if (step === "price") return seller ? "g_price_sell" : "g_price_buy";
  if (step === "check") return "k_start";
  if (step === "report") return "k_report";
  return step === "worry" ? "g_worry" : step === "answer" ? "g_answer" : "welcome";
}

/** Nobody goes back to a question they haven't reached. */
export const complete = (visit: Visit) => !!visit.side && !!visit.area && (visit.side === "think" || (!!visit.price && !!visit.worry));

export const placeName = (area: string) => (area === "US" ? "the country" : areas.find((item) => item.id === area)!.name.split(",")[0]);

/** Rough numbers to start from: a middle-priced home in the area. */
export function startingNumbers(market: Market) {
  const price = Math.round((last(market.area.series.price)?.[1] ?? 450_000) / 10_000) * 10_000;
  const each = last(market.area.series.sqft)?.[1];
  return { price, owe: Math.round((price * 0.4) / 10_000) * 10_000, sqft: each ? Math.round(price / each / 50) * 50 : 1_800 };
}

export type Reply = { title: string; text: string; more?: string };

/** One straight answer, worked out from the visitor's own numbers and the area's latest figures. */
export function replyTo(visit: Visit, market: Market): Reply {
  const place = placeName(market.area.id);
  const here = market.area.id === "US" ? "Across the country" : `In ${place}`;
  const mode = modeOf(visit.side);
  const rate = last(market.national.rate30)?.[1] ?? SAMPLE_RATE;
  const each = last(market.area.series.sqft)?.[1];
  const cuts = last(market.area.series.cuts)?.[1];
  const { price = 0, owe = 0, sqft = 0 } = visit;
  const { side } = leaning(market.area);
  const pay = payment(price * 0.8, rate);
  const { net } = takeHome(price, owe, 5, 2);
  const cutText = cuts ? ` ${here}, ${percent(cuts)} of homes cut their price in a month.` : "";
  const time: Reply = {
    title: side === "buyers" ? `${here}, buyers have more room.` : side === "sellers" ? `${here}, sellers have the upper hand.` : `${here}, it’s balanced right now.`,
    text:
      visit.side === "think"
        ? side === "buyers" ? "If you buy, you can take your time and ask for more. If you sell, price it right on day one." : side === "sellers" ? "If you sell, you can hold your price for a while. If you buy, have your loan approval ready." : "Neither side has to rush. A fair price matters more than the calendar."
        : mode === "buyer"
          ? side === "buyers" ? "You can take your time, ask for repairs, and open below the asking price." : side === "sellers" ? "Have your loan approval ready, and decide your limit before the tour." : "A fair offer with clean terms has a good chance."
          : side === "buyers" ? "Price it right on day one. Buyers have other homes to look at." : side === "sellers" ? "You can hold your price for the first two weeks, if the home shows well." : "A fair price and good photos matter more than timing.",
  };
  // Somebody who sells to buy needs to know what the sale leaves for the next home.
  const loan = Math.max(0, price - Math.max(0, net));
  const more = visit.side === "both" ? (loan ? `Buy your next home at the same price, put that money in, and you’d borrow about ${money(loan)}. That’s ${money(payment(loan, rate))} a month at ${rate.toFixed(2)}%.` : "That would pay for a home at the same price without a new loan.") : undefined;
  const keep: Reply = net >= 0
    ? { title: `You’d keep about ${money(net)}.`, text: "That’s after your mortgage, a 5% commission and 2% in closing costs. Taxes aren’t included.", more }
    : { title: `You’d be about ${money(-net)} short.`, text: "The sale wouldn’t cover your mortgage, a 5% commission and 2% in closing costs. Talk to your lender before you list." };

  switch (visit.side === "think" ? "time" : visit.worry) {
    case "afford": {
      const then = valueBefore(market.national.rate30);
      const gap = then === undefined ? 0 : pay - payment(price * 0.8, then);
      return { title: `About ${money(pay)} a month.`, text: `That’s the loan on a ${short(price)} home with 20% down, at today’s average rate of ${rate.toFixed(2)}%. Tax and insurance come on top.${Math.abs(gap) > 20 ? ` A year ago it was ${money(Math.abs(gap))} ${gap > 0 ? "less" : "more"}.` : ""}` };
    }
    case "offer":
      return each && sqft
        ? { title: `You’d pay ${money(price / sqft)} a square foot.`, text: `The middle of ${market.area.id === "US" ? "the country" : `the ${place} area`} is ${money(each)}.${cutText}${cuts ? " Asking for less is normal." : ""}` }
        : time;
    case "rent": {
      const rent = visit.rent ?? exampleRent(price);
      const { years } = yearsToBeatRent(price, rate, rent);
      return { title: years ? `Buying wins after about ${years} year${years > 1 ? "s" : ""}.` : "Renting stays ahead for 30 years.", text: `That compares a ${short(price)} home with ${visit.rent ? "your rent" : "an example rent"} of ${money(rent)} a month, if prices and rents rise 3% a year. ${visit.rent ? "Moving sooner than that favors renting." : "Set your real rent and the answer moves."}` };
    }
    case "keep":
      return keep;
    case "fix":
      return { title: "Tap the house. I’ll add it up.", text: "Pick what you’d fix on the photo. These are national averages for 2025, so get local quotes before you spend.", more };
    case "list":
      return each && sqft
        ? { title: `Your number is ${money(price / sqft)} a square foot.`, text: `Homes in ${market.area.id === "US" ? "the country" : `the ${place} area`} ask ${money(each)} in the middle. At your size, that’s ${money(Math.round((each * sqft) / 1000) * 1000)}. Condition and street can move it a lot.${cutText}`, more }
        : { ...time, more };
    default:
      return { ...time, more };
  }
}

/** Three figures that matter whatever the question was. */
export function facts(market: Market): [string, string][] {
  const days = last(market.area.series.days)?.[1];
  const rate = last(market.national.rate30)?.[1];
  const value = change(market.area.values);
  const list: [string, string][] = [];
  if (days) list.push([`${Math.round(days)} days`, "on the market"]);
  if (value !== undefined) list.push([`${value >= 0 ? "+" : "−"}${percent(value)}`, "values in a year"]);
  if (rate) list.push([`${rate.toFixed(2)}%`, "30-year rate"]);
  return list;
}

const names: Record<Mode, string> = { buyer: "Our next home", seller: "Our home" };
/** The visitor's own numbers, as the home they walk into. Rooms are unknown until they fill them in. */
export function homeFrom(visit: Visit) {
  const mode = modeOf(visit.side);
  if (!visit.price || !visit.area || !visit.sqft) return null;
  return { mode, property: { address: names[mode], city: areas.find((item) => item.id === visit.area)!.name, price: visit.price, beds: 0, baths: 0, sqft: visit.sqft, payoff: mode === "seller" ? (visit.owe ?? 0) : 0 } };
}
/** The visitor's situation in one sentence, for the persona. */
export function aboutVisit(visit: Visit) {
  const doing = { buy: "I'm buying", sell: "I'm selling", both: "I'm selling my home and buying another", think: "I'm not sure yet whether to buy or sell" };
  if (!visit.side) return "";
  const city = visit.area && visit.area !== "US" ? ` in ${areas.find((item) => item.id === visit.area)!.name}` : "";
  return `${doing[visit.side]}${city}.${visit.price ? ` The price is about ${money(visit.price)}.` : ""}`;
}

/** Only a home we filled in ourselves may be filled in again. */
export const isOurs = (home: { address: string; is_sample: boolean }) => home.is_sample || Object.values(names).includes(home.address);

export function readVisit(): Visit | null {
  try {
    const kept = JSON.parse(localStorage.getItem("visit") ?? "null") as Visit | null;
    const number = (value: unknown) => value === undefined || (typeof value === "number" && value >= 0 && value < 1e9);
    const good = kept && sides.some(([id]) => id === kept.side) && areas.some((item) => item.id === kept.area) && [kept.price, kept.owe, kept.sqft, kept.rent].every(number) && complete(kept) && (kept.side === "think" || !!worryOf(kept));
    return good ? kept : null;
  } catch {
    return null;
  }
}
