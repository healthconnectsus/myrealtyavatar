export const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const short = (value: number) =>
  Math.abs(value) >= 1e6 ? `$${(value / 1e6).toFixed(2).replace(/0$/, "")}M` : Math.abs(value) >= 1e4 ? `$${Math.round(value / 1e3)}k` : money(value);

/** National averages from the 2025 Cost vs. Value report (Zonda, Remodeling magazine): what the job costs and what it adds to the resale price. */
export type Job = { id: string; name: string; room: string; cost: number; adds: number; note: string };
export const catalogue: Job[] = [
  { id: "garage", name: "New garage door", room: "Front", cost: 4672, adds: 12507, note: "The largest thing buyers see from the street." },
  { id: "door", name: "Steel front door", room: "Front", cost: 2435, adds: 5270, note: "A day’s work, and the first thing people touch." },
  { id: "stone", name: "Stone veneer on the front", room: "Front", cost: 11702, adds: 24328, note: "Replaces a strip of tired siding at street level." },
  { id: "siding", name: "Fiber-cement siding", room: "Front", cost: 21485, adds: 24420, note: "Worth pricing when the old siding needs paint anyway." },
  { id: "kitchen", name: "Kitchen refresh", room: "Kitchen", cost: 28458, adds: 32141, note: "New fronts, counters and sink. The cabinets stay." },
  { id: "deck", name: "Wood deck", room: "Patio", cost: 18263, adds: 17350, note: "Close to break-even, and you get to use it." },
  { id: "bath", name: "Bathroom remodel", room: "Bathroom", cost: 26138, adds: 20915, note: "Do it for yourself. A sale won’t return all of it." },
  { id: "windows", name: "Vinyl windows", room: "Whole home", cost: 22073, adds: 16657, note: "Lower bills help, but resale covers about three quarters." },
  { id: "bigkitchen", name: "Full kitchen remodel", room: "Kitchen", cost: 82793, adds: 42130, note: "About half comes back. Rarely right just before a sale." },
];
export const job = (id: string) => catalogue.find((item) => item.id === id)!;

/** A mortgage payment a month, without taxes and insurance. */
export function payment(loan: number, yearlyRate: number, years = 30) {
  const rate = yearlyRate / 1200;
  const months = years * 12;
  return rate ? (loan * rate) / (1 - (1 + rate) ** -months) : loan / months;
}

/** Freddie Mac’s weekly average for a 30-year fixed loan, 17 December 2026. */
export const SAMPLE_RATE = 7.15;

export function takeHome(price: number, payoff: number, commission: number, closing: number) {
  const fee = (price * commission) / 100;
  const costs = (price * closing) / 100;
  return { fee, costs, payoff, net: price - fee - costs - payoff };
}
