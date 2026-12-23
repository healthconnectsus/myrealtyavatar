import type { AdvisorId } from "./types";

export type Advisor = { id: AdvisorId; name: string; focus: string; line: string };
export const advisors: Advisor[] = [
  { id: "nina", name: "Nina", focus: "Viewings and notes", line: "Hi, I’m Nina, your AI real estate advisor. Walk the house with me. I’ll keep the notes, so you can keep looking." },
  { id: "mateo", name: "Mateo", focus: "Prices and offers", line: "Hi, I’m Mateo, your AI real estate advisor. Let’s talk about the price before we talk about the paint." },
  { id: "amara", name: "Amara", focus: "Getting ready to sell", line: "Hi, I’m Amara, your AI real estate advisor. Let’s get this home ready, so the right buyer sees it at its best." },
  { id: "aiko", name: "Aiko", focus: "Repairs and value", line: "Hi, I’m Aiko, your AI real estate advisor. Show me a room, and we’ll work out what’s worth fixing." },
];
export const advisor = (id: AdvisorId) => advisors.find((item) => item.id === id) ?? advisors[0];

/** Every line is recorded in each advisor's own voice: /voices/ID-KEY.mp3 */
export const lines = {
  price_buy: "Start with the price per square foot, then compare three recent sales nearby. If this home sits above them, ask what justifies the difference.",
  price_sell: "Price it where the last three sales agree, not where we hope. The first two weeks on the market usually bring the most attention.",
  offer: "Decide your walk-away number before you write the offer. Then let the inspection move the price, not your emotions.",
  reno: "Fix what a buyer notices in the first minute. Small projects usually pay back better than a big remodel.",
  inspect: "Look up, look down, and ask for dates. The roof, the drainage, the furnace and the electrical panel. Those are the expensive surprises.",
  payment: "Here’s a sample monthly payment. Change the down payment and the rate, then ask a lender for a real quote.",
  net: "This is what you could keep after the sale. Check your mortgage payoff and the agreed commission first. They move this number the most.",
  staging: "Lead with the front of the house, then the kitchen. Clear the counters, open the curtains, and take the photos in daylight.",
  decide_buy: "Start with the numbers, and then your life. Check the price, the payment and the market. Then write down three things this home must do for you.",
  decide_sell: "See what the market gives you today. Then ask what the sale has to give you. A date, a price, or an easier life. That decides the plan.",
  fair: "I can’t rate a neighborhood by who lives there. Visit at different times of day, and check public school and crime data for yourself.",
  team: "Share a note and everyone on your team sees it right away. Anything you don’t share stays with you.",
  market: "Look at three things. How long homes sit, how many cut their price, and where prices are heading. Together they tell you who has more room to negotiate.",
  sales: "Recent sales tell you more than asking prices. Look for a similar size, a similar condition, and the last ninety days.",
  rates: "Rates move every week, and your payment moves with them. Here’s the latest average, and what it means for this home.",
  rent_sell: "Count the quiet costs before you rent it out. Tax, insurance, repairs and empty weeks. Then compare what’s left with what a sale would give you.",
  rent: "Renting often wins if you’ll move again soon. Buying needs time to earn back its costs. Set your own numbers, and see where it turns.",
  fallback: "I don’t have a good answer for that one yet. Ask me about sales, prices, trends, rates, rents, offers, or repairs.",
  noted: "Got it. Your note is saved.",
  shared: "Done. Your team can see it now.",
  photos: "Nice. I added your photos to the house file.",
  deck_open: "Welcome. Let me walk you through this home, and what we suggest.",
  deck_home: "Here are the facts, and the rooms that buyers will remember.",
  deck_value: "These are the improvements worth looking at before we list.",
  deck_price: "This is the price we suggest, and what you could take home.",
  deck_next: "And here’s what happens next. Shall we pick a date?",
} as const;
export type LineKey = keyof typeof lines | "hello";
export const lineText = (id: AdvisorId, key: LineKey) => (key === "hello" ? advisor(id).line : lines[key]);
