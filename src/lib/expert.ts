import type { LineKey } from "./advisors";
import type { Mode } from "./types";

export type CardKind = "price" | "offer" | "works" | "checklist" | "payment" | "net" | "staging" | "decide" | "market" | "sales" | "rates" | "rent" | "fair" | "team" | "none";
export type Answer = { line: LineKey; card: CardKind };

/** Built-in answers: the first topic that matches wins, so the narrow ones come first. */
export function answer(question: string, mode: Mode): Answer {
  const has = (pattern: RegExp) => pattern.test(question);
  const sell = mode === "seller";
  if (has(/crime|\bsafe(ty)?\b|school|demographic|who lives|(good|nice|bad|best) (area|neighbou?rhood)|(area|neighbou?rhood|neighbou?rs) like/i)) return { line: "fair", card: "fair" };
  if (has(/\brent|\blease|tenant|landlord/i)) return { line: sell ? "rent_sell" : "rent", card: "rent" };
  if (has(/\bsold\b|(recent|nearby|neighbou?rhood|local|last|latest) sales?|sell(s|ing)? for|sales (near|around|in)|\bcomps?\b|comparable/i)) return { line: "sales", card: "sales" };
  if (has(/(interest|mortgage) rates?|rates? (going|doing|now|today|this|drop|fall|rise|high|low|up|down)|are rates|refinanc|wait for .*rate/i)) return { line: "rates", card: "rates" };
  if (has(/(buyer|seller)[’']?s['’]? market|market|trend|inventory|going (up|down)|(rising|falling|dropping|forecast)|neighbou?rhood|days? (on|to)|how (long|fast|quickly)/i)) return { line: "market", card: "market" };
  if (has(/mortgage|month|down payment|afford|loan|interest|rate\b|financ/i)) return { line: "payment", card: "payment" };
  if (has(/take home|walk away with|net\b|proceeds|commission|closing cost|payoff|keep after|left after/i)) return { line: "net", card: "net" };
  if (has(/renovat|remodel|kitchen|bath|improv|upgrade|paint|roi|worth (doing|fixing)|garage|deck\b|siding|window|before (i|we) sell/i)) return { line: "reno", card: "works" };
  if (has(/inspect|roof|furnace|drain|check|look (for|at)|tour|viewing|repair|condition|problem|hidden|surprise|red flag/i)) return { line: "inspect", card: "checklist" };
  if (has(/offer|negotiat|bid|counter|walk.?away|below asking|over asking/i)) return { line: "offer", card: "offer" };
  if (has(/list (it|this|the \w+|our \w+|my \w+) (for|at)\b|asking price|(what|which) price/i)) return { line: sell ? "price_sell" : "price_buy", card: "price" };
  if (has(/stag|photo|show|list(ing)? (it|the)|open house|curb|get(ting)? .*ready|prepare|present/i)) return { line: "staging", card: "staging" };
  if (has(/price|worth|value|fair|compar|comps?\b|cost|expensive|overpriced|per square/i)) return { line: sell ? "price_sell" : "price_buy", card: "price" };
  if (has(/team|share|note|agent|partner|invite|privat/i)) return { line: "team", card: "team" };
  if (has(/should (i|we)|decid|decision|right (home|house|time)|buy|sell|ready|unsure|help/i)) return { line: sell ? "decide_sell" : "decide_buy", card: "decide" };
  return { line: "fallback", card: "none" };
}

export const suggestions: Record<Mode, string[]> = {
  buyer: ["Is it a buyer’s market?", "What did similar homes sell for?", "Is it priced right?", "What are interest rates doing?", "Should we rent or buy?", "What would it cost a month?", "What should we offer?", "What should I check on the tour?", "Should we buy this home?"],
  seller: ["Is it a seller’s market?", "What did similar homes sell for?", "What should we list it for?", "Would renting it out make sense?", "What is worth fixing before we sell?", "What would I take home?", "How do I get it ready for photos?", "Is now the right time to sell?"],
};

export const checklist = [
  ["Roof", "Age, last repair, and who did it"],
  ["Drainage", "Does the ground slope away from the foundation?"],
  ["Furnace and AC", "The year on the sticker, and the service record"],
  ["Electrical panel", "Brand, age, and room for more circuits"],
  ["Water heater", "Year, and any rust at the base"],
  ["Windows", "Fog between the panes means a failed seal"],
];
export const shots = [
  ["Front of the house", "Early or late light, cars out of the driveway"],
  ["Kitchen", "Counters clear, one bowl of fruit at most"],
  ["Living room", "Curtains open, lamps on"],
  ["Primary bedroom", "Plain bedding, nothing under the bed"],
  ["Outdoor space", "Set the table as if someone is coming"],
];
