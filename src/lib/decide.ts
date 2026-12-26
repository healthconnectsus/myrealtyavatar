import type { LineKey } from "./advisors";
import { change, last, leaning, percent, rentOrBuy, saleRate, valueBefore, type Market } from "./market";
import { job, money, payment, SAMPLE_RATE, short, takeHome } from "./money";
import type { Mode, Property } from "./types";

export type Feeling = "love" | "ok" | "change";
export type Point = "for" | "even" | "against";
export type RoomId = "front" | "living" | "kitchen" | "bedroom" | "patio";
export type RoundId = "price" | "market" | "money" | "years" | "home";
export type Answers = { mode?: Mode; rooms: Partial<Record<RoomId, Feeling>>; rounds: Partial<Record<RoundId, Point>> };
export type Other = { name: string; done: boolean; sample?: boolean; answers?: Answers };
export type Watch = { kind: "rate" | "price"; below: number; met: boolean };
export type Decision = { answers: Answers; done: boolean; others: Other[]; watches: Watch[] };

/** Where the camera walks through to the next room, and the job that "I'd change it" prices. */
export const rooms: { id: RoomId; name: string; line: LineKey; door: string; job?: string; match: RegExp }[] = [
  { id: "front", name: "The front", line: "w_front", door: "48% 56%", job: "door", match: /front|outside|exterior/i },
  { id: "living", name: "Living room", line: "w_living", door: "88% 52%", match: /living|family/i },
  { id: "kitchen", name: "Kitchen", line: "w_kitchen", door: "35% 38%", job: "kitchen", match: /kitchen/i },
  { id: "bedroom", name: "Primary bedroom", line: "w_bedroom", door: "20% 45%", job: "windows", match: /bed/i },
  { id: "patio", name: "Patio", line: "w_patio", door: "58% 62%", job: "deck", match: /patio|yard|garden|deck/i },
];
export const feelings: Record<Mode, Record<Feeling, string>> = {
  buyer: { love: "I love it", ok: "I can live with it", change: "I’d change it" },
  seller: { love: "Buyers will love it", ok: "It’s fine as it is", change: "I’d fix it first" },
};
export const jobsFor = (answers: Answers) => rooms.flatMap((room) => (answers.rooms[room.id] === "change" && room.job ? [job(room.job)] : []));

export type Case = { big: string; text: string };
export type Round = { id: RoundId; name: string; lines: [LineKey, LineKey]; for: Case; against: Case };
export const roundIds: Record<Mode, RoundId[]> = { buyer: ["price", "market", "money", "years", "home"], seller: ["price", "market", "money", "home"] };
export const roundNames: Record<RoundId, string> = { price: "The price", market: "The market", money: "The money", years: "The years", home: "The house" };

/** Both sides of each question, told with the same figures. Neither side gets a number the other can't see. */
export function rounds(home: Property, answers: Answers, market: Market): Round[] {
  const area = market.area;
  const place = area.id === "US" ? "the country" : `the ${area.name.split(",")[0]} area`;
  const buyer = home.mode === "buyer";
  const rate = last(market.national.rate30)?.[1] ?? SAMPLE_RATE;
  const mine = home.price / home.sqft;
  const local = last(area.series.sqft)?.[1];
  const value = change(area.values);
  const five = change(area.values, 60);
  const days = last(area.series.days)?.[1];
  const homes = change(area.series.homes);
  const cuts = last(area.series.cuts)?.[1];
  const side = leaning(area).side;
  const loved = rooms.filter((room) => answers.rooms[room.id] === "love").length;
  const jobs = jobsFor(answers);
  const cost = jobs.reduce((sum, item) => sum + item.cost, 0);
  const adds = jobs.reduce((sum, item) => sum + item.adds, 0);
  const loan = home.price * 0.8;
  const pay = payment(loan, rate);
  const sale = saleRate();
  const net = takeHome(home.price, home.payoff, 5, 2).net;
  const list: Round[] = [];

  const overArea: Case = local
    ? { big: `${mine >= local ? "+" : "−"}${percent(mine / local - 1, 0)}`, text: `This home asks ${money(mine)} a square foot. The middle of ${place} is ${money(local)}.${mine > local ? " Ask what makes up the difference." : " Ask why it’s lower."}` }
    : { big: money(mine), text: "That’s the price of every square foot, hallways included." };
  if (buyer)
    list.push({
      id: "price", name: roundNames.price, lines: ["d_price_for", "d_price_against"], against: overArea,
      for: home.is_sample
        ? { big: money(Math.abs(home.price - sale * home.sqft)), text: `That’s all that stands between the asking price and the middle of three sample sales nearby. It’s ${percent(Math.abs(mine / sale - 1))}, and prices are there to be negotiated.` }
        : { big: cuts ? percent(cuts) : money(home.price * 0.03), text: cuts ? `of homes in ${place} cut their price in one month. An asking price is where the talking starts.` : "That’s what 3% off the asking price is worth. It starts with asking." },
    });
  else
    list.push({
      id: "price", name: roundNames.price, lines: ["d_price_for", "d_price_against"],
      for: five !== undefined && five > 0 ? { big: `+${percent(five)}`, text: `Homes in ${place} are worth that much more than five years ago. You’d be selling some of that gain.` } : { big: money(home.price), text: "A fair price today is a fact. A better price next year is a hope." },
      against: cuts ? { big: percent(cuts), text: `of homes in ${place} cut their price in one month. If yours is one of them, you lose time and bargaining room.` } : overArea,
    });

  const slow: Case = { big: days ? `${Math.round(days)} days` : "Slow", text: `That’s how long homes in ${place} sit.${homes !== undefined && homes > 0 ? ` There are ${percent(homes, 0)} more of them than a year ago.` : ""}` };
  const drift: Case = value === undefined ? { big: "?", text: `Nobody knows where prices in ${place} go next. Don’t build your plan on it.` } : { big: `${value >= 0 ? "+" : "−"}${percent(value)}`, text: `That’s what values in ${place} did in a year.` };
  list.push(
    buyer
      ? {
          id: "market", name: roundNames.market, lines: ["d_market_for", "d_market_against"],
          for: side === "sellers" ? { big: homes !== undefined ? `${homes < 0 ? "−" : "+"}${percent(homes, 0)}` : slow.big, text: `That’s the change in homes for sale in ${place}. Waiting may not bring you more choice.` } : { ...slow, text: `${slow.text} You have time to look twice and ask for more.` },
          against: { ...drift, text: `${drift.text} ${value === undefined ? "" : value <= 0.02 ? "Waiting a few months may cost you little." : "You’d be buying after the climb, not before it."}`.trim() },
        }
      : {
          id: "market", name: roundNames.market, lines: ["d_market_for", "d_market_against"],
          for: { ...drift, text: `${drift.text} ${value === undefined ? "" : value <= 0.02 ? "Waiting hasn’t been paying." : "You’d sell while buyers can see it going up."}`.trim() },
          against: { ...slow, text: `${slow.text} Plan for a longer sale than you’d like.` },
        },
  );

  if (buyer) {
    const less = pay - payment(loan, rate - 1);
    const then = valueBefore(market.national.rate30);
    const gap = then === undefined ? 0 : pay - payment(loan, then);
    list.push({
      id: "money", name: roundNames.money, lines: ["d_money_for", "d_money_against"],
      for: { big: `−${money(less)}`, text: "a month, if rates ever fall by one point and you refinance. Nobody can promise that, but the price you agree on stays the same." },
      against: { big: money(pay), text: `a month at ${rate.toFixed(2)}%, with 20% down and before tax and insurance.${Math.abs(gap) > 20 ? ` A year ago the same loan cost ${money(Math.abs(gap))} ${gap > 0 ? "less" : "more"}.` : ""}` },
    });
    const ten = ownership(home, rate, 10);
    const { years: ahead, rent } = yearsToBeatRent(home.price, rate);
    list.push({
      id: "years", name: roundNames.years, lines: ["d_years_for", "d_years_against"],
      for: { big: short(ten.yours), text: "is the part of the home you could own after ten years, if prices rise 3% a year. A landlord never sends that back." },
      against: { big: ahead ? `${ahead} year${ahead > 1 ? "s" : ""}` : "30+ years", text: `is how long it takes to beat renting at ${money(rent)} a month. That rent is an example, so put in a real one.` },
    });
  } else
    list.push({
      id: "money", name: roundNames.money, lines: ["d_net_for", "d_net_against"],
      for: { big: money(net), text: "is what you’d keep, after your mortgage, a 5% commission and 2% in costs. Before tax." },
      against: { big: `${rate.toFixed(2)}%`, text: "is the average rate on your next mortgage. If your loan today is cheaper, moving costs more than the movers." },
    });

  list.push({
    id: "home", name: roundNames.home, lines: ["d_home_for", "d_home_against"],
    for: { big: `${loved} of 5`, text: buyer ? (loved ? "rooms made you say “I love it”. That was you, not me." : "rooms won you over. Still, you walked all the way to the end.") : loved ? "rooms are ready for buyers, by your own count." : "rooms felt ready. That makes the list short to write, at least." },
    against: jobs.length
      ? { big: money(cost), text: `is what your changes cost on average: ${jobs.map((item) => item.name.toLowerCase()).join(", ")}. ${adds >= cost ? "On average it comes back when you sell, but you pay for it first." : `On average, ${money(adds)} of it comes back when you sell.`}` }
      : { big: "0", text: buyer ? "things you’d change. An inspector may find a few more, so keep that step." : "things you’d fix. Ask an agent to walk through with fresh eyes." },
  });
  return list;
}

/** A rent to start from, until somebody types a real one. Cheaper homes usually rent for a larger share of their price. */
export const exampleRent = (price: number) => Math.round((price * Math.max(0.0035, Math.min(0.006, 0.006 - (price - 300_000) * 2.6e-9))) / 50) * 50;

/** The first year in which owning beats an example rent, with prices and rents rising 3% a year. */
export function yearsToBeatRent(price: number, rate: number, rent = exampleRent(price)) {
  return { rent, years: Array.from({ length: 30 }, (_, i) => i + 1).find((years) => rentOrBuy({ price, rent, years, growth: 0.03, rate }).ahead > 0) };
}

/** What is paid off and what the bank still holds, if prices rise by the same share every year. */
export function ownership(home: Property, rate: number, years: number, growth = 0.03) {
  const loan = home.price * 0.8;
  const month = rate / 1200;
  const n = years * 12;
  const pay = payment(loan, rate);
  const owed = Math.max(0, month ? loan * (1 + month) ** n - (pay * ((1 + month) ** n - 1)) / month : loan - pay * n);
  const value = home.price * (1 + growth) ** years;
  return { value, owed, yours: value - owed, share: (value - owed) / value };
}
/** What a seller keeps when they wait, with the payoff left as it is today. */
export function waiting(home: Property, years: number, growth = 0.03) {
  const value = home.price * (1 + growth) ** years;
  const { net } = takeHome(value, home.payoff, 5, 2);
  return { value, yours: net, owed: value - net, share: Math.max(0, net / value) };
}

export function score(answers: Answers) {
  const all = Object.values(answers.rounds);
  return all.filter((item) => item === "for").length - all.filter((item) => item === "against").length;
}
export function verdict(answers: Answers, mode: Mode) {
  const total = score(answers);
  if (total >= 2) return mode === "buyer" ? { title: "You’re leaning yes.", next: "Get your loan approval, book the inspection, and set your limit before you make an offer." } : { title: "You’re leaning toward selling.", next: "Agree on the repairs, get the photos done, and pick the week you go live." };
  if (total <= -2) return mode === "buyer" ? { title: "Not this one, or not yet.", next: "That’s an answer too. Say what would have to change, and let the numbers come to you." } : { title: "You’re leaning toward waiting.", next: "Then wait on purpose. Say what you’re waiting for, so you’ll know when it’s here." };
  return { title: "You’re on the fence.", next: Object.values(answers.rounds).includes("even") ? "Look at the points you called too close. One better number could settle it." : "Both sides won points with you. Pick the one that matters most, and see what would tip it." };
}

/** Only answers we know are kept, so nothing else can be stored through this door. */
export function cleanAnswers(raw: unknown): Answers {
  const given = (raw ?? {}) as Answers;
  const pick = <K extends string, V extends string>(from: Partial<Record<K, V>> | undefined, keys: readonly K[], values: readonly V[]) =>
    Object.fromEntries(keys.filter((key) => values.includes(from?.[key] as V)).map((key) => [key, from![key]])) as Partial<Record<K, V>>;
  return {
    mode: given.mode === "seller" ? "seller" : "buyer",
    rooms: pick(given.rooms, rooms.map((room) => room.id), ["love", "ok", "change"] as const),
    rounds: pick(given.rounds, ["price", "market", "money", "years", "home"] as const, ["for", "even", "against"] as const),
  };
}
export const finished = (answers: Answers) => rooms.every((room) => answers.rooms[room.id]) && roundIds[answers.mode ?? "buyer"].every((id) => answers.rounds[id]);

/** Daniel is a made-up co-buyer, so there is somebody to compare with before a real partner joins. */
export const danielSays = (mode: Mode): Answers => ({ mode, rooms: { front: "love", living: "love", kitchen: "ok", bedroom: "love", patio: "change" }, rounds: { price: "even", market: "for", money: "against", ...(mode === "buyer" && { years: "for" as const }), home: "for" } });
