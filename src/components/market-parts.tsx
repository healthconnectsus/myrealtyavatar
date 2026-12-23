"use client";

import { exampleRent } from "@/lib/decide";
import { useState } from "react";
import { assumed, change, dayName, last, leaning, monthName, percent, rentOrBuy, saleRate, sampleSales, valueBefore, type Market, type Point } from "@/lib/market";
import { money, payment, short } from "@/lib/money";
import type { Property } from "@/lib/types";
import { Icon } from "./icon";
import { LineChart } from "./line-chart";

export const Move = ({ value, months = "a year" }: { value?: number; months?: string }) =>
  value === undefined ? null : <span className="move">{Math.abs(value) < 0.0005 ? `Same as ${months} ago` : `${value > 0 ? "▲" : "▼"} ${percent(value)} in ${months}`}</span>;

/** Days and shares are compared as they are: "7.7% more days" helps nobody. */
function Step({ points, unit }: { points: Point[]; unit: "days" | "cuts" }) {
  const [now, then] = [last(points), valueBefore(points)];
  if (!now || then === undefined) return null;
  const by = unit === "days" ? Math.round(now[1] - then) : Math.round((now[1] - then) * 1000) / 10;
  return <span className="move">{by ? `${by > 0 ? "▲" : "▼"} ${Math.abs(by)} ${unit === "days" ? "day" : "point"}${Math.abs(by) === 1 ? "" : "s"} in a year` : "Same as a year ago"}</span>;
}

const place = (market: Market) => (market.area.id === "US" ? "the United States" : `the ${market.area.name.split(",")[0]} area`);

export function verdictText(market: Market, mode: Property["mode"]) {
  const { side } = leaning(market.area);
  const buyer = mode === "buyer";
  if (side === "buyers") return { title: "Leans toward buyers", advice: buyer ? "You can take your time, ask for repairs, and open below the asking price." : "Price it right on day one. Buyers have other homes to look at." };
  if (side === "sellers") return { title: "Leans toward sellers", advice: buyer ? "Have your loan approval ready, and decide your limit before the tour." : "You can hold your price for the first two weeks, if the home shows well." };
  return { title: "Balanced for now", advice: buyer ? "A fair offer with clean terms has a good chance." : "A fair price and good photos matter more than timing." };
}

/** Who has more room to negotiate, with every sign it was read from. */
export function Leaning({ market, mode }: { market: Market; mode: Property["mode"] }) {
  const { signs } = leaning(market.area);
  const { title, advice } = verdictText(market, mode);
  const month = last(market.area.series.days)?.[0];
  return (
    <div className="lean">
      <p className="lean-top"><span>{market.area.id === "US" ? "United States" : `${market.area.name} area`}{month && `, ${monthName(month)}`}</span><b>{title}</b>{advice}</p>
      <ul>{signs.map((sign) => <li key={sign.text}>{sign.text}<em>{sign.to === "neither" ? "Neutral" : sign.to === "buyers" ? "Helps buyers" : "Helps sellers"}</em></li>)}</ul>
    </div>
  );
}

const views = {
  price: { name: "Asking price", label: "Median asking price", show: (v: number) => short(v) },
  sqft: { name: "Per sq ft", label: "Median asking price per square foot", show: (v: number) => money(v) },
  days: { name: "Days for sale", label: "Median days on the market", show: (v: number) => `${Math.round(v)} days` },
  homes: { name: "Homes for sale", label: "Homes for sale", show: (v: number) => Math.round(v).toLocaleString("en-US") },
  cuts: { name: "Price cuts", label: "Share of homes that cut their price", show: (v: number) => percent(v) },
} as const;
type View = keyof typeof views;

/** The five area figures. Picking one draws its history. */
export function Trends({ market }: { market: Market }) {
  const [view, setView] = useState<View>("price");
  const points = (key: View): Point[] => market.area.series[key];
  return (
    <div className="trends">
      <div className="figures" role="group" aria-label="Choose a figure">
        {(Object.keys(views) as View[]).map((key) => {
          const now = last(points(key));
          return now && <button key={key} aria-pressed={view === key} onClick={() => setView(key)}><span>{views[key].name}</span><b>{views[key].show(now[1])}</b>{key === "days" || key === "cuts" ? <Step points={points(key)} unit={key} /> : <Move value={change(points(key))} />}</button>;
        })}
      </div>
      {points(view).length < 6 ? <p className="hint">We have this figure for {points(view).map(([date, value]) => `${monthName(date)} (${views[view].show(value)})`).join(" and ")}. The chart starts once there are more months.</p> : <LineChart key={view + market.area.id} points={points(view)} label={views[view].label} show={views[view].show} when={monthName} />}
    </div>
  );
}

export function Sales({ home }: { home: Property }) {
  const rate = saleRate();
  const mine = home.price / home.sqft;
  if (!home.is_sample) return <p>This demo can’t look up sales near {home.address} yet. Ask your agent for three sales of a similar size from the last 90 days, then ask me if the price is right.</p>;
  return (
    <>
      <div className="table-wrap">
        <table className="sales">
          <thead><tr><th>Sample sale</th><th>Sold for</th><th>Per sq ft</th></tr></thead>
          <tbody>
            {sampleSales.map((sale) => <tr key={sale.street}><td><b>{sale.street}</b><span>{sale.beds} bd · {sale.sqft.toLocaleString("en-US")} sq ft · {sale.when}</span><span>{sale.note}</span></td><td>{money(sale.price)}</td><td>{money(sale.price / sale.sqft)}</td></tr>)}
            <tr className="mine"><td><b>{home.address}</b><span>{home.beds > 0 && `${home.beds} bd · `}{home.sqft.toLocaleString("en-US")} sq ft · {home.mode === "seller" ? "your price" : "asking"}</span></td><td>{money(home.price)}</td><td>{money(mine)}</td></tr>
          </tbody>
        </table>
      </div>
      <p>At the middle sale’s {money(rate)} a square foot, this home comes to <b>{money(rate * home.sqft)}</b>. {home.mode === "seller" ? "Your price" : "The asking price"} is {percent(mine / rate - 1)} {mine >= rate ? "above" : "below"} that.</p>
      <p className="hint"><span className="sample">Sample data</span> These sales are made up for the demo. Real ones need a connection to sales records.</p>
    </>
  );
}

export function Rates({ market, home }: { market: Market; home: Property }) {
  const { rate30, rate15 } = market.national;
  const now = last(rate30)!;
  const then = valueBefore(rate30);
  const loan = home.price * 0.8;
  const pay = payment(loan, now[1]);
  return (
    <>
      <div className="facts">
        <p><span>30-year fixed</span><b>{now[1].toFixed(2)}%</b><small>{then !== undefined && `${then.toFixed(2)}% a year ago`}</small></p>
        {last(rate15) && <p><span>15-year fixed</span><b>{last(rate15)![1].toFixed(2)}%</b><small>{valueBefore(rate15) !== undefined && `${valueBefore(rate15)!.toFixed(2)}% a year ago`}</small></p>}
        <p><span>This home, 20% down</span><b>{money(pay)}</b><small>a month, loan only</small></p>
      </div>
      <LineChart points={rate30} label="Average 30-year fixed mortgage rate" show={(v) => `${v.toFixed(2)}%`} when={dayName} />
      <p>
        {then !== undefined && Math.abs(payment(loan, then) - pay) >= 1 && <>At last year’s rate the payment would be {money(Math.abs(payment(loan, then) - pay))} {payment(loan, then) > pay ? "higher" : "lower"}. </>}
        Half a point less would save {money(pay - payment(loan, now[1] - 0.5))} a month.
      </p>
      <p className="hint">Freddie Mac’s weekly average, {dayName(now[0])}. Your credit, loan size and points change your own rate.</p>
    </>
  );
}

export function RentBuy({ market, home }: { market: Market | null; home: Property }) {
  const [rent, setRent] = useState(exampleRent(home.price));
  const [years, setYears] = useState(7);
  const [growth, setGrowth] = useState(3);
  const rate = (market && last(market.national.rate30)?.[1]) || 7.15;
  const result = (n: number) => rentOrBuy({ price: home.price, rent, years: n, growth: growth / 100, rate });
  const now = result(years);
  const turn = Array.from({ length: 30 }, (_, i) => i + 1).find((n) => result(n).ahead > 0);
  const rents = market && change(market.national.rents);
  const slider = (label: string, value: number, set: (value: number) => void, min: number, max: number, step: number, show: string) => (
    <label className="range"><span>{label}</span><b>{show}</b><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => set(Number(event.target.value))} /></label>
  );
  const top = Math.max(1000, Math.round((home.price * 0.008) / 50) * 50);
  if (home.mode === "seller") {
    const yearly = rent * 12;
    const left = yearly - home.price * assumed.running - yearly * 0.05;
    return (
      <>
        {slider("Rent you could ask", rent, setRent, Math.round(top * 0.1 / 50) * 50, top, 50, `${money(rent)} a month`)}
        <dl>
          <div><dt>Rent in a year</dt><dd>{money(yearly)}</dd></div>
          <div><dt>Tax, insurance and upkeep, 2% example</dt><dd>−{money(home.price * assumed.running)}</dd></div>
          <div><dt>Empty weeks, 5% example</dt><dd>−{money(yearly * 0.05)}</dd></div>
          <div className="strong"><dt>Left before your mortgage</dt><dd>{left < 0 && "−"}{money(Math.abs(left))}</dd></div>
        </dl>
        <p>That’s {left < 0 ? "a loss of " : ""}{percent(left / home.price)} of the home’s price a year, before any mortgage payment and income tax. Compare it with what you could take home from a sale.</p>
        <p className="hint">The starting rent is an example, not an estimate for this home. {rents != null && `Rents across the country ${rents >= 0 ? "rose" : "fell"} ${percent(rents)} in the last year.`}</p>
      </>
    );
  }
  return (
    <>
      {slider("Rent for a similar home", rent, setRent, Math.round(top * 0.1 / 50) * 50, top, 50, `${money(rent)} a month`)}
      {slider("How long you’d stay", years, setYears, 1, 30, 1, `${years} year${years > 1 ? "s" : ""}`)}
      {slider("Home prices each year", growth, setGrowth, -3, 8, 0.5, `${growth > 0 ? "+" : ""}${growth}%`)}
      <dl>
        <div><dt>Owning, first month</dt><dd>{money(now.monthly)}</dd></div>
        <div><dt>Renting, first month</dt><dd>{money(rent)}</dd></div>
        <div className="strong"><dt>After {years} year{years > 1 && "s"}, {now.ahead > 0 ? "buying" : "renting"} is ahead by</dt><dd>{money(Math.abs(now.ahead))}</dd></div>
      </dl>
      <p>{turn ? (turn === 1 ? "With these numbers, buying is ahead from the first year." : `With these numbers, buying pulls ahead after about ${turn} years.`) : "With these numbers, renting stays ahead for 30 years."}</p>
      <p className="hint">The starting rent is an example. We assume 20% down at {rate.toFixed(2)}%, 2% a year for tax, insurance and upkeep, 2% to buy, 7% to sell, rents rising 3% a year, and 4% earned on money you don’t put in. {rents != null && `Rents across the country ${rents >= 0 ? "rose" : "fell"} ${percent(rents)} in the last year.`}</p>
    </>
  );
}

/** This home's price per square foot beside the area's. */
export function AgainstArea({ market, home }: { market: Market; home: Property }) {
  const area = last(market.area.series.sqft);
  if (!area) return null;
  const mine = home.price / home.sqft;
  const top = Math.max(mine, area[1]);
  return (
    <div className="against">
      {([["This home", mine, "adds"], [market.area.id === "US" ? "United States" : `${market.area.name.split(",")[0]} area`, area[1], "cost"]] as const).map(([name, value, kind]) => <p key={kind}><span>{name}</span><i className={kind} style={{ width: `${(value / top) * 100}%` }} /><b>{money(value)}</b></p>)}
      <p className="hint">Asking price per square foot. The area figure mixes every kind of home, so a newer or central home can sit well above it.</p>
    </div>
  );
}

export function Values({ market }: { market: Market }) {
  const now = last(market.area.values);
  const year = change(market.area.values);
  const five = change(market.area.values, 60);
  if (!now || year === undefined) return null;
  const word = (value: number) => (Math.abs(value) < 0.0005 ? "held level" : `${value > 0 ? "rose" : "fell"} ${percent(value)}`);
  return <p>Homes in {place(market)} {word(year)} in value over the last year{five !== undefined && <>, and {word(five)} over five years</>}. <span className="hint">Federal house price index, quarter starting {monthName(now[0])}.</span></p>;
}

export function marketNote(market: Market, home: Property) {
  const { signs } = leaning(market.area);
  const rate = last(market.national.rate30);
  const sqft = last(market.area.series.sqft);
  return [
    `${verdictText(market, home.mode).title}: ${market.area.name}${sqft ? `, ${monthName(sqft[0])}` : ""}.`,
    ...signs.map((sign) => `${sign.text}.`),
    sqft && `Asking price per sq ft: ${money(sqft[1])} in the area, ${money(home.price / home.sqft)} for this home.`,
    rate && `30-year fixed rate: ${rate[1].toFixed(2)}% on ${dayName(rate[0])}.`,
  ].filter(Boolean).join("\n");
}

export const Sources = ({ market }: { market: Market }) => (
  <p className="hint">Asking prices, days, homes for sale and price cuts: Realtor.com. Rates: Freddie Mac. Home values: Federal Housing Finance Agency. Rents: Bureau of Labor Statistics. {!market.live && "The latest update didn’t arrive, so these are the last figures we saved. "}<a href="/sources">About our numbers</a></p>
);
export const Loading = ({ failed }: { failed: boolean }) => <p className="hint" role="status">{failed ? "The market figures didn’t load. Check your connection and open this again." : "Getting the latest figures…"}</p>;
export const NoteButton = ({ onClick }: { onClick: () => void }) => <button className="btn" onClick={onClick}><Icon name="plus" />Save these figures as a note</button>;
