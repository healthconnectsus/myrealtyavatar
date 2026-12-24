import type { LineKey } from "./advisors";
import { exampleRent, yearsToBeatRent } from "./decide";
import { modeOf, placeName, readVisit, type Visit } from "./greet";
import { areaFor, assumed, change, last, leaning, percent, type Market } from "./market";
import { catalogue, job, money, payment, SAMPLE_RATE, short, takeHome } from "./money";
import type { Mode, Property } from "./types";

/**
 * How well somebody knows their own purchase or sale. They guess a figure first and see the real one after,
 * so the grade measures what they know and not how many pages they opened. It says nothing about whether to buy or sell.
 */
export type TopicId = "month" | "cash" | "market" | "price" | "years" | "keep" | "time" | "fix";
export type Mark = { score: number; hard?: boolean };
export type Marks = Partial<Record<TopicId, Mark>>;

type Slide = { min: number; max: number; step: number; truth: number; show: (value: number) => string; near: number; far: number };
type Pick = { options: [id: string, text: string][]; right: string };
export type Quiz = { ask: string; slide?: Slide; pick?: Pick; big: string; why: string };
export type Topic = { id: TopicId; name: string; line: LineKey; first: Quiz; hard: Quiz; question: string };

export const topicIds: Record<Mode, TopicId[]> = { buyer: ["month", "cash", "market", "price", "years"], seller: ["keep", "time", "market", "price", "fix"] };
export const topicNames: Record<TopicId, string> = {
  month: "The monthly cost", cash: "The cash you need", market: "Who has more room", price: "The local price", years: "How long to stay", keep: "What you’d keep", time: "How long it takes", fix: "What pays back",
};
/** What to ask in the demo home about each topic (src/lib/expert.ts). */
const questions: Record<Mode, Partial<Record<TopicId, string>>> = {
  buyer: { month: "What would it cost a month?", cash: "What would it cost a month?", market: "Is it a buyer’s market?", price: "Is it priced right?", years: "Should we rent or buy?" },
  seller: { keep: "What would I take home?", time: "Is it a seller’s market?", market: "Is it a seller’s market?", price: "What should we list it for?", fix: "What is worth fixing before we sell?" },
};
export const questionFor = (id: TopicId, mode: Mode) => questions[mode][id] ?? questions[mode].market!;

const full = 100;
export const missed = 40;
export function rate(quiz: Quiz, guess: number | string) {
  if (quiz.pick) return guess === quiz.pick.right ? full : missed;
  const off = Math.abs(Number(guess) - quiz.slide!.truth);
  return off <= quiz.slide!.near ? full : off <= quiz.slide!.far ? 75 : missed;
}
/** Close enough to plan with is within a tenth; within a quarter is on the right track. */
const about = (truth: number, scale = Math.abs(truth)) => ({ truth, near: scale * 0.1, far: scale * 0.25 });
const cash = { show: money };
const keeps = (value: number) => (value < 0 ? `You’d owe ${money(-value)}` : money(value));

export function topicsFor(visit: Visit, market: Market): Topic[] {
  const mode = modeOf(visit.side);
  const price = visit.price ?? 0;
  const owe = visit.owe ?? 0;
  const sqft = visit.sqft ?? 0;
  const area = market.area;
  const place = area.id === "US" ? "the country" : `the ${placeName(area.id)} area`;
  const now = last(market.national.rate30)?.[1] ?? SAMPLE_RATE;
  const days = last(area.series.days)?.[1];
  const each = last(area.series.sqft)?.[1];
  const cuts = last(area.series.cuts)?.[1];
  const moved = change(area.values);
  const { side, signs } = leaning(area);
  const list: Topic[] = [];
  const add = (id: TopicId, line: LineKey, first: Quiz, hard: Quiz) => list.push({ id, name: topicNames[id], line, first, hard, question: questionFor(id, mode) });

  const cutQuiz: Quiz | null = cuts === undefined ? null : {
    ask: `Out of 100 homes for sale in ${place}, how many cut their price in a month?`,
    slide: { min: 0, max: 60, step: 1, truth: Math.round(cuts * 100), near: 3, far: 8, show: (value) => `${value} of 100` },
    big: `${Math.round(cuts * 100)} of 100`,
    why: mode === "buyer" ? "So asking for less is normal. It isn’t rude." : "A price that starts too high often ends up here.",
  };
  const daysQuiz: Quiz | null = !days ? null : {
    ask: `How many days does a home in ${place} usually stay on the market?`,
    slide: { min: 5, max: 150, step: 1, ...about(Math.round(days)), show: (value) => `${value} days` },
    big: `${Math.round(days)} days`,
    why: mode === "buyer" ? "That’s about how long you have to look twice." : "Add about a month after that for the paperwork, and plan your move around it.",
  };
  const marketQuiz: Quiz = {
    ask: `In ${place}, who has more room to negotiate right now?`,
    pick: { options: [["buyers", "Buyers"], ["neither", "Neither side"], ["sellers", "Sellers"]], right: side },
    big: side === "buyers" ? "Buyers have more room" : side === "sellers" ? "Sellers have more room" : "Neither side does",
    why: `${signs.slice(0, 2).map((sign) => sign.text).join(". ")}.`,
  };
  const valuesQuiz: Quiz | null = moved === undefined ? null : {
    ask: `What did home values in ${place} do in the past year?`,
    pick: { options: [["up", "Went up"], ["flat", "Barely moved"], ["down", "Went down"]], right: moved > 0.01 ? "up" : moved < -0.01 ? "down" : "flat" },
    big: `${moved >= 0 ? "+" : "−"}${percent(moved)} in a year`,
    why: "That’s what happened, not a promise about next year.",
  };
  const priceTopic = () => {
    if (!each || !sqft) return;
    const usual = Math.round((each * sqft) / 1000) * 1000;
    const mine = price / sqft;
    add(
      "price",
      "k_price",
      {
        ask: `What does a square foot cost in the middle of ${place}?`,
        slide: { min: 50, max: 1200, step: 5, ...about(Math.round(each)), ...cash },
        big: `${money(each)} a square foot`,
        why: `${mode === "buyer" ? "Your price works out to" : "Your number works out to"} ${money(mine)}. ${Math.abs(mine / each - 1) < 0.03 ? "That’s right in the middle." : `That’s ${percent(mine / each - 1, 0)} ${mine > each ? "above" : "below"} the middle, so know the reason why.`}`,
      },
      {
        ask: `So what would a home of ${sqft.toLocaleString("en-US")} square feet ask in the middle of ${place}?`,
        slide: { min: 50_000, max: Math.max(3_000_000, Math.ceil((usual * 1.4) / 1e6) * 1e6), step: 10_000, ...about(usual), ...cash },
        big: money(usual),
        why: `That’s ${money(each)} times ${sqft.toLocaleString("en-US")}. Condition and street can move it a lot.`,
      },
    );
  };

  if (mode === "buyer") {
    const loan = price * 0.8;
    const pay = payment(loan, now);
    const dear = payment(loan, now + 1);
    add(
      "month",
      "k_month",
      {
        ask: `You borrow ${short(loan)} for this home. What does the loan cost a month?`,
        slide: { min: 0, max: Math.ceil((price * 0.014) / 1000) * 1000, step: 50, ...about(pay), ...cash },
        big: `${money(pay)} a month`,
        why: `That’s 20% down at today’s average rate of ${now.toFixed(2)}%. Tax and insurance come on top.`,
      },
      {
        ask: `Now the rate goes up one point, to ${(now + 1).toFixed(2)}%. What does it cost a month?`,
        slide: { min: 0, max: Math.ceil((price * 0.014) / 1000) * 1000, step: 50, truth: dear, near: dear * 0.05, far: dear * 0.12, ...cash },
        big: `${money(dear)} a month`,
        why: `One point adds ${money(dear - pay)} every month. That’s why the rate matters as much as the price.`,
      },
    );
    const need = price * (assumed.down + assumed.buying);
    const less = price * (0.1 + assumed.buying);
    const range = { min: 0, max: Math.ceil((price * 0.5) / 10_000) * 10_000, step: 1000 };
    add(
      "cash",
      "k_cash",
      { ask: "How much cash do you need on the day you buy, with 20% down?", slide: { ...range, ...about(need), ...cash }, big: money(need), why: `${money(price * assumed.down)} down, plus about ${money(price * assumed.buying)} in closing costs. We count 2% here, and it can be more, so ask a lender for an estimate.` },
      { ask: "And if you put only 10% down?", slide: { ...range, ...about(less), ...cash }, big: money(less), why: "Less cash today means a bigger loan, and usually mortgage insurance on top of it." },
    );
    add("market", "k_market", marketQuiz, daysQuiz ?? cutQuiz ?? valuesQuiz ?? marketQuiz);
    priceTopic();
    const rent = visit.rent ?? exampleRent(price);
    const more = Math.round((rent * 1.2) / 50) * 50;
    const stay = (monthly: number) => yearsToBeatRent(price, now, monthly).years ?? 30;
    const years = (monthly: number): Slide => ({ min: 1, max: 30, step: 1, truth: stay(monthly), near: 1, far: 4, show: (value) => (value === 1 ? "1 year" : value === 30 ? "30 years or never" : `${value} years`) });
    const long = (monthly: number) => (stay(monthly) === 30 ? "30 years or never" : `${stay(monthly)} year${stay(monthly) > 1 ? "s" : ""}`);
    add(
      "years",
      "k_years",
      { ask: `Compared with renting at ${money(rent)} a month, how long must you stay before buying wins?`, slide: years(rent), big: long(rent), why: `If prices and rents rise 3% a year. ${visit.rent ? "Leave sooner, and renting was cheaper." : "That rent is an example, so your own changes the answer."}` },
      { ask: `And if the rent were ${money(more)}?`, slide: years(more), big: long(more), why: "The more you’d pay in rent, the sooner buying catches up." },
    );
  } else {
    const net = takeHome(price, owe, 5, 2).net;
    const low = price * 0.95;
    const lower = takeHome(low, owe, 5, 2).net;
    const scale = (value: number) => ({ ...about(value, Math.max(Math.abs(value), price * 0.1)), ...cash });
    const range = { min: owe > price * 0.8 ? -Math.ceil((price * 0.25) / 10_000) * 10_000 : 0, max: Math.ceil(price / 10_000) * 10_000, step: 1000 };
    add(
      "keep",
      "k_keep",
      { ask: `Your home sells for ${short(price)}. How much of that do you keep?`, slide: { ...range, ...scale(net) }, big: keeps(net), why: `After your ${money(owe)} mortgage, a 5% commission and 2% in closing costs. Taxes aren’t included.` },
      { ask: `The best offer is 5% lower, at ${money(low)}. What do you keep now?`, slide: { ...range, truth: lower, near: price * 0.02, far: price * 0.05, ...cash }, big: keeps(lower), why: `The price falls ${money(price - low)}, and ${money(net - lower)} of that comes out of your pocket. The mortgage stays the same.` },
    );
    if (daysQuiz) add("time", "k_time", daysQuiz, cutQuiz ?? daysQuiz);
    add("market", "k_market", marketQuiz, valuesQuiz ?? marketQuiz);
    priceTopic();
    const kitchen = job("bigkitchen");
    const garage = job("garage");
    add(
      "fix",
      "k_fix",
      { ask: "Which of these jobs gives the most back for each dollar, when you sell?", pick: { options: ["bigkitchen", "windows", "garage", "bath"].map((id) => [id, catalogue.find((item) => item.id === id)!.name]), right: "garage" }, big: garage.name, why: `On average it costs ${money(garage.cost)} and adds ${money(garage.adds)} to the price. Big remodels usually don’t earn back what they cost.` },
      { ask: `A full kitchen remodel costs about ${money(kitchen.cost)}. How much of that comes back in the price?`, slide: { min: 0, max: 120_000, step: 1000, ...about(kitchen.adds), ...cash }, big: money(kitchen.adds), why: "About half. That’s a national average for 2025, so get local quotes before you spend." },
    );
  }
  return list;
}

export type Grade = { letter: "A" | "B" | "C" | "D"; score: number; known: number; total: number; done: boolean; title: string };
/** The average of the topics answered so far. It is final once every topic has an answer. */
export function gradeOf(marks: Marks, ids: TopicId[]): Grade | null {
  const scores = ids.flatMap((id) => (marks[id] ? [marks[id].score] : []));
  if (!scores.length) return null;
  const score = Math.round(scores.reduce((sum, item) => sum + item, 0) / scores.length);
  const letter = score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : "D";
  const title = { A: "You know this deal.", B: "You know most of it.", C: "You have the outline.", D: "You’re just getting started." }[letter];
  return { letter, score, known: scores.length, total: ids.length, done: scores.length === ids.length, title };
}
export const weakest = (marks: Marks, ids: TopicId[]) => ids.filter((id) => (marks[id]?.score ?? 0) < full).sort((a, b) => (marks[a]?.score ?? 0) - (marks[b]?.score ?? 0))[0];

/** The grade belongs to these numbers. Other numbers have other answers, so it starts over. It stays in the visitor's own browser. */
type Kept = { mode: Mode; about: string; ids: TopicId[]; marks: Marks };
const aboutOf = (visit: Visit) => [modeOf(visit.side), visit.area, visit.price, visit.owe, visit.sqft].join("|");
function readKept(): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem("grasp") ?? "null") as Kept | null;
    if (!kept || !(kept.mode in topicIds) || !Array.isArray(kept.ids)) return null;
    const ids = topicIds[kept.mode].filter((id) => kept.ids.includes(id));
    const marks = Object.fromEntries(ids.filter((id) => [full, 75, missed].includes(kept.marks?.[id]?.score as number)).map((id) => [id, { score: kept.marks[id]!.score, hard: kept.marks[id]!.hard === true }])) as Marks;
    return { mode: kept.mode, about: String(kept.about), ids, marks };
  } catch {
    return null;
  }
}
export const readMarks = (visit: Visit): Marks => {
  const kept = readKept();
  return kept?.about === aboutOf(visit) ? kept.marks : {};
};
export const keepMarks = (visit: Visit, ids: TopicId[], marks: Marks) => localStorage.setItem("grasp", JSON.stringify({ mode: modeOf(visit.side), about: aboutOf(visit), ids, marks } satisfies Kept));
/** For the pages after the front page: the grade, as long as it was given for this side and this price. */
export function readGrade(mode: Mode, price?: number) {
  const kept = readKept();
  const same = kept?.mode === mode && (price === undefined || kept.about.split("|")[2] === String(price));
  const grade = same ? gradeOf(kept!.marks, kept!.ids) : null;
  return grade ? { grade, ids: kept!.ids, marks: kept!.marks, weak: weakest(kept!.marks, kept!.ids) } : null;
}

/** Takes the numbers of a home along to the grade, so nobody has to type them twice. */
export function carry({ mode, price, payoff, sqft, city }: Property) {
  const before = readVisit();
  if (before && modeOf(before.side) === mode && before.price === price) return;
  const side = before?.side === "both" ? "both" : mode === "buyer" ? "buy" : "sell";
  localStorage.setItem("visit", JSON.stringify({ side, area: areaFor(city), price, owe: payoff, sqft, worry: mode === "buyer" ? "afford" : "keep" } satisfies Visit));
}
