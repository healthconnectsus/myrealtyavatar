"use client";

import Link from "next/link";
import { useState } from "react";
import { decide } from "@/lib/decision";
import type { Listing, Task, UserDesk } from "@/lib/desk-types";
import { areas, dayName, last, type Market } from "@/lib/market";
import { money, payment, SAMPLE_RATE, short, takeHome } from "@/lib/money";
import type { Event } from "@/lib/types";
import { AgainstArea, Leaning, Loading, Rates, RentBuy, Sales, Sources, Trends, Values, verdictText } from "../market-parts";
import { ago } from "../team-tab";
import { useMarket, type MarketView } from "../use-market";
import { totals } from "../value-lab";
import { Columns, TEAL } from "./charts";
import { Decide, inputsOf } from "./decide";
import { Glyph } from "./glyph";
import { Brief, Card, count, due, Empty, Face, Form, greeting, Pick, Pill, Sheet, Tile, type Alert, type Tools } from "./ui";

export const advisorOf = (desk: UserDesk) => desk.agency?.advisor ?? "nina";
export const tool = (desk: UserDesk, tab: string) => `/home?with=${advisorOf(desk)}&tab=${tab}`;
const eventLine = (event: Event) => (event.kind === "note" ? `shared a note: ${event.text}` : event.text);
const monthly = (price: number, rate: number, down = 20) => payment(price * (1 - down / 100), rate);

export function userAlerts(desk: UserDesk): Alert[] {
  const unread = desk.home.events.filter((event) => !event.mine && event.id > desk.home.seen).length;
  return [
    ...(desk.home.placeholder ? [{ text: "Add the address and price of your home", href: `${tool(desk, "talk")}&edit=1` }] : []),
    ...(desk.decision.counter && !desk.decision.answer ? [{ text: `${desk.agent?.name ?? "Your agent"} has a new price for you`, href: "/dashboard/decide" }] : []),
    ...desk.tasks.filter((task) => !task.done_at && task.due && due(task.due).soon).map((task) => ({ text: task.title, href: "/dashboard/plan" })),
    ...(unread ? [{ text: `${count(unread, "new update")} from your team`, href: tool(desk, "team") }] : []),
  ];
}

export function TaskRow({ task, act, who }: { task: Task; act: Tools["act"]; who?: string }) {
  const when = due(task.due);
  return (
    <li className={task.done_at ? "done" : ""}>
      <button className="tickbox" role="checkbox" aria-checked={!!task.done_at} aria-label={task.title} onClick={() => act({ do: "task.done", id: task.id, done: !task.done_at })}>{task.done_at && <Glyph name="check" />}</button>
      <span>{task.title}{who && <small>{who}</small>}</span>
      {!task.done_at && task.due && <time className={when.late ? "late" : ""}>{when.late ? `Late, ${when.text.toLowerCase()}` : when.text}</time>}
    </li>
  );
}

type Props = { desk: UserDesk; tools: Tools; view: MarketView; market: Market | null; rate: number };

/** The pages for a buyer or seller. They share one set of market figures, so every payment uses the same rate. */
export function UserArea({ desk, tools, page }: { desk: UserDesk; tools: Tools; page: string }) {
  const { property } = desk.home;
  const view = useMarket(property.city);
  const market = view.market?.area.id === view.area ? view.market : null;
  const props: Props = { desk, tools, view, market, rate: last(market?.national.rate30 ?? [])?.[1] ?? SAMPLE_RATE };
  if (page === "decide") return <Decide desk={desk} tools={tools} market={market} rate={props.rate} />;
  if (page === "market") return <UserMarket {...props} />;
  if (page === "homes") return <UserHomes {...props} />;
  if (page === "numbers") return <UserNumbers key={`${property.mode} ${property.price} ${props.rate}`} {...props} />;
  if (page === "plan") return <UserPlan desk={desk} tools={tools} />;
  return <UserOverview {...props} />;
}

function UserMarket({ desk, view, market }: Props) {
  const p = desk.home.property;
  return (
    <>
      <div className="bar tools"><label className="area-label">Area <select value={view.area} onChange={(event) => view.setArea(event.target.value)}>{areas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      {view.area === "US" && !desk.home.placeholder && <p className="sub">We don’t have figures for {p.city} by itself, so these cover the whole country. Pick a metro area if one is close.</p>}
      {!market ? <section className="card"><Loading failed={view.failed} /></section> : (
        <>
          <Leaning market={market} mode={p.mode} />
          <Card title="Prices and trends"><Trends market={market} /><Values market={market} /></Card>
          <div className="two-up">
            {!desk.home.placeholder && <Card title="This home against the area"><AgainstArea market={market} home={p} /></Card>}
            {!desk.home.placeholder && <Card title="Sales nearby"><Sales home={{ ...p, is_sample: p.is_sample && desk.me.sandbox }} /></Card>}
            {last(market.national.rate30) && <Card title="Interest rates"><Rates market={market} home={p} /></Card>}
            <section className="card answer"><div className="card-top"><h2>{p.mode === "buyer" ? "Rent or buy" : "Sell it, or rent it out"}</h2></div><RentBuy market={market} home={p} /></section>
          </div>
          <Sources market={market} />
        </>
      )}
    </>
  );
}

function UserOverview({ desk, tools, market, view, rate }: Props) {
  const { property: p, works, events } = desk.home;
  const buying = p.mode === "buyer";
  const open = desk.tasks.filter((task) => !task.done_at);
  const done = desk.tasks.length - open.length;
  const work = totals(works);
  const net = takeHome(p.price, p.payoff, 5, 1.5);
  const next = open[0];
  const per = Math.round(p.price / p.sqft);
  const v = decide(inputsOf(desk, desk.decision, rate));
  const line = v.line === null ? "" : `Your line is ${money(v.line)}.`;
  const others = desk.listings.filter((item) => item.verdict !== "no");
  const cheapest = [...others].sort((a, b) => a.price / a.sqft - b.price / b.sqft)[0];
  return (
    <>
      <Brief
        who={advisorOf(desk)}
        title={`${greeting()}${desk.me.name === "You" ? "" : `, ${desk.me.name.split(" ")[0]}`}`}
        actions={[(desk.home.placeholder ? ["Add the home", `${tool(desk, "talk")}&edit=1`, "plus"] : ["See my line", "/dashboard/decide", "scale"]), ["Ask a question", tool(desk, "talk"), "talk"], ["Record a note", tool(desk, "notes"), "mic"], [buying ? "Compare homes" : "Open the presentation", buying ? "/dashboard/homes" : tool(desk, "deck"), buying ? "compare" : "deck"]]}
      >
        {desk.home.placeholder
          ? "Tell me about the home first: its address, price and size. Then I can work out the numbers for you."
          : buying
            ? <>{p.address} would cost about <b>{money(monthly(p.price, rate))} a month</b> with 20% down.{cheapest && per > cheapest.price / cheapest.sqft ? <> {cheapest.address} asks less a square foot.</> : ""}{line && <> {line}</>}{market && <> {place(market)} {verdictText(market, p.mode).title.replace("Leans", "leans").replace("Balanced", "is balanced")}.</>}{next && <> Next: {lower(next.title)}.</>}</>
            : <>At {money(p.price)} you’d take home about <b>{money(net.net)}</b> after a 5% commission, closing costs and your mortgage.{market && <> {place(market)} {verdictText(market, p.mode).title.replace("Leans", "leans").replace("Balanced", "is balanced")}.</>}{next && <> Next: {lower(next.title)}.</>}</>}
      </Brief>
      <div className="tiles">
        <Tile label={desk.home.placeholder ? (buying ? "Your budget" : "Expected price") : buying ? "Asking price" : "Your price"} value={money(p.price)} sub={desk.home.placeholder ? "A starting point, until you add the home" : `$${per} a square foot`} />
        {buying ? <Tile label="Monthly payment" value={money(monthly(p.price, rate))} sub={`20% down at ${rate}%, before taxes and insurance`} href="/dashboard/numbers" /> : <Tile label="Take-home" value={money(net.net)} sub="After commission, closing costs and mortgage" href="/dashboard/numbers" />}
        <Tile label="Value of the work" value={works.length ? `+${money(work.adds)}` : "$0"} sub={works.length ? `for ${money(work.cost)} of work` : "No renovation picked yet"} href={tool(desk, "value")} />
        <Tile label="Steps done" value={desk.tasks.length ? `${done} of ${desk.tasks.length}` : "0"} sub={next ? `Next: ${next.title}` : desk.tasks.length ? "You’re ready to decide" : "Start your plan"} meter={desk.tasks.length ? done / desk.tasks.length : undefined} href="/dashboard/plan" />
      </div>
      <div className="three-up">
        <Card title="Your next steps" link={["Whole plan", "/dashboard/plan"]}>
          {open.length ? <ul className="tasks">{open.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} act={tools.act} />)}</ul> : <Empty>Nothing is waiting for you.</Empty>}
        </Card>
        <Card title="From your team" link={["Team", tool(desk, "team")]}>
          {events.length ? <ul className="lines">{events.slice(0, 4).map((event) => <li key={event.id}><Face name={event.author} photo={event.author === "Emma" && desk.me.sandbox ? "/avatar/elena.jpg" : event.author === "Daniel" && desk.me.sandbox ? "/avatar/lukas.jpg" : null} /><span><b>{event.mine ? "You" : event.author}</b><small>{eventLine(event)}</small></span><time>{ago(event.created_at)}</time></li>)}</ul> : <Empty>Invite your partner or agent, and what they share shows up here.</Empty>}
        </Card>
        <Card title="Home file" link={["Open", tool(desk, "photos")]}>
          <ul className="fact-list">
            <li><span>Notes</span><b>{desk.home.notes}</b></li>
            <li><span>Photos</span><b>{desk.home.photos}</b></li>
            <li><span>People on your team</span><b>{desk.home.people}</b></li>
            <li><span>Presentation</span>{desk.home.published ? <Pill kind="good">Published</Pill> : <Pill>Draft</Pill>}</li>
            {desk.agent && <li><span>Your agent</span><b>{desk.agent.name}</b></li>}
          </ul>
        </Card>
      </div>
      <Card title={market ? `${place(market)} right now` : "The market right now"} link={["Whole market", "/dashboard/market"]}>{market ? <><Trends market={market} /><Sources market={market} /></> : <Loading failed={view.failed} />}</Card>
    </>
  );
}
const place = (market: Market) => (market.area.id === "US" ? "The national market" : `The ${market.area.name.split(",")[0]} market`);
/** "Get a quote" reads as "get a quote" in the middle of a sentence. */
const lower = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);

function RateChart({ price, down, rate }: { price: number; down: number; rate: number }) {
  const data = Array.from({ length: 9 }, (_, i) => Math.round((rate + (i - 4) * 0.5) * 100) / 100).filter((n) => n > 0);
  return (
    <Columns
      title="Monthly payment at different interest rates"
      note={`${money(price)} with ${down}% down over 30 years, before taxes and insurance. The dark column is ${rate}%.`}
      data={data.map((n) => ({ label: `${n}%`, full: n === rate ? `${n}%, your rate` : `${n}%`, values: [monthly(price, n, down)], quiet: n !== rate }))}
      series={[{ name: "a month", color: TEAL }]} format={(n) => money(n)}
    />
  );
}
function PriceChart({ price, payoff, commission }: { price: number; payoff: number; commission: number }) {
  return (
    <Columns
      title="What you’d take home at different sale prices"
      note={`After a ${commission}% commission, 1.5% closing costs and ${money(payoff)} of mortgage. The dark column is your price.`}
      data={[-8, -6, -4, -2, 0, 2, 4, 6, 8].map((n) => { const at = price * (1 + n / 100); return { label: short(at), full: n === 0 ? `${money(at)}, your price` : `${money(at)}, ${n > 0 ? "+" : ""}${n}%`, values: [Math.max(0, takeHome(at, payoff, commission, 1.5).net)], quiet: n !== 0 }; })}
      series={[{ name: "to you", color: TEAL }]} format={(n) => money(n)} axis={(n) => short(n)}
    />
  );
}

function UserHomes({ desk, tools, rate }: Props) {
  const [adding, setAdding] = useState(false);
  const p = desk.home.property;
  const own: Listing = { id: "own", address: p.address, city: p.city, price: p.price, beds: p.beds, baths: p.baths, sqft: p.sqft, verdict: "maybe" };
  const all = desk.home.placeholder ? desk.listings : [own, ...desk.listings];
  const still = all.filter((item) => item.verdict !== "no");
  const best = (value: (item: Listing) => number, low = true) => (still.length > 1 ? (low ? Math.min : Math.max)(...still.map(value)) : NaN);
  const rows: [string, (item: Listing) => number, (n: number) => string, boolean][] = [
    ["Price", (item) => item.price, money, true], ["Per square foot", (item) => Math.round(item.price / item.sqft), (n) => `$${n}`, true],
    ["Monthly payment", (item) => Math.round(monthly(item.price, rate)), money, true], ["Down payment, 20%", (item) => item.price * 0.2, money, true],
    ["Square feet", (item) => item.sqft, (n) => n.toLocaleString("en-US"), false], ["Bedrooms", (item) => item.beds, String, false], ["Baths", (item) => item.baths, String, false],
  ];
  return (
    <>
      <div className="bar"><p>Side by side, with the same down payment and rate for each. A green number is the best in its row.</p><button className="dbtn main" onClick={() => setAdding(true)}><Glyph name="plus" />Add a home</button></div>
      {all.length === 0 ? <section className="card"><Empty>No homes yet. Add the ones you’re looking at, and compare them here.</Empty></section> : (
        <section className="card scroll">
          <table className="versus">
            <thead><tr><th>{" "}</th>{all.map((item) => <th key={item.id} className={item.verdict === "no" ? "out" : ""}><b>{item.address}</b><small>{item.city}</small></th>)}</tr></thead>
            <tbody>
              {rows.map(([name, value, format, low]) => <tr key={name}><th>{name}</th>{all.map((item) => <td key={item.id} className={`${item.verdict === "no" ? "out" : ""} ${value(item) === best(value, low) ? "best" : ""}`}>{format(value(item))}</td>)}</tr>)}
              <tr><th>Your call</th>{all.map((item) => <td key={item.id}>{item.id === "own" ? <Pill kind="good">Your home file</Pill> : <div className="call"><Pick label={`Your call on ${item.address}`} value={item.verdict} options={[["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]]} onChange={(verdict) => tools.act({ do: "listing.verdict", id: item.id, verdict })} /><button className="ico" aria-label={`Remove ${item.address}`} onClick={() => tools.act({ do: "listing.remove", id: item.id }, "Removed from your list")}><Glyph name="trash" /></button></div>}</td>)}</tr>
            </tbody>
          </table>
        </section>
      )}
      {adding && (
        <Sheet title="Add a home" onClose={() => setAdding(false)}>
          <Form
            button="Add to my list"
            fields={[{ name: "address", label: "Street address", wide: true }, { name: "city", label: "City, state and ZIP", optional: true, wide: true }, { name: "price", label: "Asking price ($)", type: "number" }, { name: "sqft", label: "Square feet", type: "number" }, { name: "beds", label: "Bedrooms", type: "number" }, { name: "baths", label: "Baths", type: "number" }]}
            onSend={async (values) => (await tools.act({ do: "listing.add", ...values }, "Added to your list")) && setAdding(false)}
          />
        </Sheet>
      )}
    </>
  );
}

function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format: (n: number) => string; onChange: (n: number) => void }) {
  return <label className="slider"><span>{label}<b>{format(value)}</b></span><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}

function UserNumbers({ desk, market, rate: today }: Props) {
  const p = desk.home.property;
  const buying = p.mode === "buyer";
  const [price, setPrice] = useState(p.price);
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(today);
  const [fee, setFee] = useState(5);
  const loan = price * (1 - down / 100);
  const month = payment(loan, rate);
  const sale = takeHome(price, p.payoff, fee, 1.5);
  const step = Math.max(1000, Math.round(p.price / 200 / 1000) * 1000);
  return (
    <>
      <div className="two-up">
        <Card title="Change the numbers">
          <Slider label={buying ? "Price" : "Sale price"} value={price} min={Math.round(p.price * 0.7)} max={Math.round(p.price * 1.3)} step={step} format={money} onChange={setPrice} />
          {buying ? (
            <>
              <Slider label="Down payment" value={down} min={0} max={60} step={1} format={(n) => `${n}%, ${money((price * n) / 100)}`} onChange={setDown} />
              <Slider label="Interest rate" value={rate} min={3} max={11} step={0.01} format={(n) => `${n.toFixed(2)}%`} onChange={(n) => setRate(Math.round(n * 100) / 100)} />
            </>
          ) : <Slider label="Commission" value={fee} min={0} max={8} step={0.25} format={(n) => `${n}%, ${money((price * n) / 100)}`} onChange={setFee} />}
          <p className="sub">{buying ? `${today}% is Freddie Mac’s average for a 30-year fixed loan on ${dayName(last(market?.national.rate30 ?? [])?.[0] ?? "2026-12-17")}. A lender will quote you your own rate.` : "The mortgage payoff comes from your home’s details. Ask your lender for the exact amount."}</p>
        </Card>
        <section className="card answer-card">
          <span className="label">{buying ? "Each month" : "You’d take home"}</span>
          <output>{money(buying ? month : sale.net)}</output>
          <ul className="fact-list">
            {buying ? (
              <><li><span>Loan</span><b>{money(loan)}</b></li><li><span>Cash for the down payment</span><b>{money(price - loan)}</b></li><li><span>Interest over 30 years</span><b>{money(month * 360 - loan)}</b></li>{down < 20 && <li><span>Mortgage insurance</span><b>Likely, ask your lender</b></li>}</>
            ) : (
              <><li><span>Commission</span><b>{money(sale.fee)}</b></li><li><span>Closing costs, about 1.5%</span><b>{money(sale.costs)}</b></li><li><span>Mortgage payoff</span><b>{money(p.payoff)}</b></li></>
            )}
          </ul>
          {buying && <p className="sub">Property tax, insurance and association fees come on top.</p>}
        </section>
      </div>
      {buying ? <RateChart price={price} down={down} rate={rate} /> : <PriceChart price={price} payoff={p.payoff} commission={fee} />}
    </>
  );
}

const starters: Record<string, string[]> = {
  buyer: ["Write down three things this home must do for you", "Get a lender’s pre-approval letter", "Compare it with two other homes", "Set your walk-away number", "Decide: make an offer, or pass"],
  seller: ["Write down what the sale has to give you", "Ask your lender for the mortgage payoff", "Pick the repairs that pay back", "Agree on a price with your agent", "Decide: list now, or wait"],
};
function UserPlan({ desk, tools }: { desk: UserDesk; tools: Tools }) {
  const open = desk.tasks.filter((task) => !task.done_at), done = desk.tasks.filter((task) => task.done_at);
  const buying = desk.home.property.mode === "buyer";
  return (
    <div className="two-up wide-left">
      <Card title={buying ? "On the way to an offer, or a clear no" : "On the way to a sale, or a good reason to wait"}>
        {desk.tasks.length > 0 && <div className="progress"><i className="meter"><i style={{ width: `${(done.length / desk.tasks.length) * 100}%` }} /></i><span>{done.length} of {desk.tasks.length} done</span></div>}
        <ul className="tasks">{open.map((task) => <TaskRow key={task.id} task={task} act={tools.act} />)}</ul>
        {done.length > 0 && <><h3 className="label">Done</h3><ul className="tasks">{done.map((task) => <TaskRow key={task.id} task={task} act={tools.act} />)}</ul></>}
        {desk.tasks.length === 0 && <><Empty>Your plan is empty. Start with five steps that help most {buying ? "buyers" : "sellers"}, or add your own.</Empty><button className="dbtn main" onClick={async () => { for (const title of starters[buying ? "buyer" : "seller"]) if (!(await tools.act({ do: "task.add", title }))) return; }}>Start with five steps</button></>}
      </Card>
      <Card title="Add a step">
        <Form key={desk.tasks.length} button="Add step" fields={[{ name: "title", label: "What has to be done?", wide: true }, { name: "due", label: "By when", type: "date", optional: true, wide: true }]} onSend={(values) => tools.act({ do: "task.add", ...values }, "Added to your plan")} />
        <p className="sub">{desk.agent ? `${desk.agent.name} can see your steps and add new ones.` : "Only you see these steps."} <Link href={tool(desk, "talk")}>Ask your advisor what comes next</Link>.</p>
      </Card>
    </div>
  );
}
