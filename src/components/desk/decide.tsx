"use client";

import Link from "next/link";
import { useState } from "react";
import { advisor } from "@/lib/advisors";
import { decide, levers, type Inputs, type Verdict } from "@/lib/decision";
import type { Decision, Must, UserDesk } from "@/lib/desk-types";
import { saleRate, type Market } from "@/lib/market";
import { money, payment, short } from "@/lib/money";
import { NO_ROOM, Stage } from "../stage";
import { useSynced } from "../use-home";
import { Glyph } from "./glyph";
import { Card, Empty, type Tools } from "./ui";
import { advisorOf, tool } from "./user-pages";

type Mine = Pick<Decision, "limit" | "down" | "musts">;

/** Everything the line is worked out from. Sample sales only count in the sample. */
export function inputsOf(desk: UserDesk, mine: Mine, rate: number): Inputs {
  const p = desk.home.property;
  const homes = desk.listings.filter((item) => item.verdict !== "no").map((item) => item.price / item.sqft);
  return { seller: p.mode === "seller", price: p.price, sqft: p.sqft, payoff: p.payoff, ...mine, rate, perFoot: desk.me.sandbox ? [...homes, saleRate()] : homes };
}

export function headline(v: Verdict, seller: boolean, price: number) {
  if (v.answer === "never") return seller ? "Not now." : "Not this one.";
  if (v.line === null) return seller ? "What do you need from the sale?" : "What can you pay a month?";
  if (v.answer === "open") return "Almost there.";
  if (v.answer === "yes") return seller ? `Sell. ${money(price)} is above your line.` : `Yes, at ${money(price)}.`;
  return seller ? `Wait, or ask ${money(v.line)}.` : `Yes, at ${money(v.line)}.`;
}

function why(v: Verdict, x: Inputs) {
  if (v.missed.length) return `It misses something you can’t do without: ${v.missed[0].text.toLowerCase()}. A lower price doesn’t fix that.`;
  if (v.line === null) return x.seller ? "Tell me what you need to have left, and I’ll find the lowest price you can say yes to." : "Tell me your limit, and I’ll find the highest price you can say yes to.";
  if (v.unsure.length) return `Your line is ${money(v.line)}, but one thing is still open: ${v.unsure[0].text.toLowerCase()}.`;
  const gap = Math.abs(x.price - v.line);
  if (x.seller) return v.answer === "yes" ? `You can go ${money(gap)} lower and still leave with what you need.` : `Your price would leave you short. You need ${money(gap)} more.`;
  const reason = v.hold === "money" ? "above that, the payment goes over your limit" : "above that, similar homes give you more for the money";
  return v.answer === "yes" ? `You have ${money(gap)} of room. Your line is ${money(v.line)}: ${reason}.` : `The asking price is ${money(gap)} too high. Your line is here because ${reason}.`;
}

export function Decide({ desk, tools, rate }: { desk: UserDesk; tools: Tools; market: Market | null; rate: number }) {
  const p = desk.home.property;
  const seller = p.mode === "seller";
  const [mine, setMine] = useSynced<Mine>({ limit: desk.decision.limit, down: desk.decision.down, musts: desk.decision.musts }, (value) => tools.act({ do: "decision.save", ...value }));
  const [what, setWhat] = useState<number | null>(null);
  const [must, setMust] = useState("");
  const [sending, setSending] = useState(false);
  const x = inputsOf(desk, mine, rate);
  const price = what ?? p.price;
  const real = decide(x), v = decide({ ...x, price });
  const { sent, counter, answer } = desk.decision;
  const agent = desk.agent?.name.split(" ")[0] ?? "your agent";
  const low = Math.round((Math.min(p.price, real.line ?? p.price) * 0.88) / 1000) * 1000, high = Math.round((Math.max(p.price, real.line ?? p.price) * 1.1) / 1000) * 1000;
  const at = (value: number) => Math.max(0, Math.min(100, ((value - low) / (high - low)) * 100));
  const edge = real.line === null || real.answer === "never" ? null : at(real.line);
  const monthly = (value: number) => payment(value * (1 - mine.down / 100), rate);
  const setMusts = (musts: Must[]) => setMine({ ...mine, musts });
  if (desk.home.placeholder)
    return <section className="card"><Empty>Your line needs a home. Add its address, price and size, and come back.</Empty><Link className="dbtn main" href={`${tool(desk, "talk")}&edit=1`}><Glyph name="plus" />Add the home</Link></section>;

  return (
    <>
      {counter && !answer && (
        <section className="card counter" role="status">
          <div><span className="label">New price from {agent}</span><b>{money(counter.price)}</b>
            <p>{real.line === null ? "Set your line to compare it." : (seller ? counter.price >= real.line : counter.price <= real.line) ? "That’s on the right side of your line." : `That’s ${money(Math.abs(counter.price - real.line))} ${seller ? "below" : "above"} your line.`} {counter.text && `“${counter.text}”`}</p></div>
          <div className="counter-do"><button className="dbtn main" onClick={() => tools.act({ do: "decision.answer", go: true }, `${agent} knows it’s a yes`)}>Yes, go ahead</button><button className="dbtn" onClick={() => tools.act({ do: "decision.answer", go: false }, `${agent} knows you’re holding your line`)}>No, hold my line</button><button className="quiet" onClick={() => setWhat(counter.price)}>Show it on my line</button></div>
        </section>
      )}
      <section className={`verdict ${v.answer}`}>
        <div className="verdict-who"><Stage who={advisorOf(desk)} scene={NO_ROOM} muted /></div>
        <div className="verdict-text" aria-live="polite">
          <span className="label">{p.address}{what !== null && `, if the price were ${money(what)}`}</span>
          <h2>{headline(v, seller, price)}</h2>
          <p>{why(v, { ...x, price })}</p>
        </div>
        {real.line !== null && (
          <div className="ruler">
            <div className="ruler-top">
              {edge !== null && <span className={edge > 65 ? "ruler-line flip" : "ruler-line"} style={{ left: `${edge}%` }}><b>{money(real.line)}</b>Your line</span>}
              <div className="track" style={edge === null ? undefined : { background: `linear-gradient(90deg, ${seller ? "#f3a678" : "#2ba58d"} ${edge}%, ${seller ? "#2ba58d" : "#f3a678"} ${edge}%)` }} />
              <input type="range" min={low} max={high} step={1000} value={price} aria-label="Try another price" aria-valuetext={`${money(price)}: ${headline(v, seller, price)}`} onChange={(event) => setWhat(Number(event.target.value))} />
            </div>
            <div className="ruler-end"><span>{short(low)}</span><span>{what === null ? "Drag to try another price" : <button className="quiet" onClick={() => setWhat(null)}>Back to {money(p.price)}</button>}</span><span>{short(high)}</span></div>
          </div>
        )}
      </section>
      <div className="three-up">
        <Card title={seller ? "What you need" : "What you can pay"}>
          {seller ? (
            <label className="slider"><span>Left after the sale<b>{mine.limit ? money(mine.limit) : "Not set"}</b></span><input type="range" min={0} max={Math.round(Math.max(p.price, 100000) / 5000) * 5000} step={5000} value={mine.limit} onChange={(event) => setMine({ ...mine, limit: Number(event.target.value) })} /></label>
          ) : (
            <>
              <label className="slider"><span>Most you’d pay a month<b>{mine.limit ? money(mine.limit) : "Not set"}</b></span><input type="range" min={0} max={Math.max(2000, Math.round((payment(p.price, rate) * 1.5) / 50) * 50)} step={50} value={mine.limit} onChange={(event) => setMine({ ...mine, limit: Number(event.target.value) })} /></label>
              <label className="slider"><span>Down payment<b>{mine.down}%, {money((p.price * mine.down) / 100)}</b></span><input type="range" min={0} max={80} value={mine.down} onChange={(event) => setMine({ ...mine, down: Number(event.target.value) })} /></label>
            </>
          )}
          <ul className="fact-list">
            <li><span>{seller ? "Lowest price that leaves it" : "Highest price for that payment"}</span><b>{real.money === null ? "Set it above" : money(real.money)}</b></li>
            <li><span>{seller ? "What similar homes point to" : "Where similar homes stop you"}</span><b>{real.homes === null ? <Link href="/dashboard/homes">Add two homes</Link> : money(real.homes)}</b></li>
            {!seller && <li><span>Payment at {money(price)}</span><b>{money(monthly(price))}</b></li>}
          </ul>
          <p className="sub">{seller ? "After a 5% commission, 1.5% closing costs and your mortgage payoff." : `Loan only, over 30 years at ${rate}%. Tax and insurance come on top.`}{desk.me.sandbox && " The similar homes are made up."}</p>
        </Card>
        <Card title={seller ? "What has to be true first" : "What it must have"}>
          {mine.musts.length ? (
            <ul className="musts">{mine.musts.map((item, i) => (
              <li key={i}><span>{item.text}</span>
                <div className="seg" role="group" aria-label={item.text}>{([[true, "Yes"], [null, "Not sure"], [false, "No"]] as const).map(([met, name]) => <button key={name} aria-pressed={item.met === met} onClick={() => setMusts(mine.musts.map((old, n) => (n === i ? { ...old, met } : old)))}>{name}</button>)}</div>
                <button className="ico" aria-label={`Remove: ${item.text}`} onClick={() => setMusts(mine.musts.filter((_, n) => n !== i))}><Glyph name="close" /></button></li>
            ))}</ul>
          ) : <Empty>{seller ? "What has to be true before you sell? A date, a next home, a reason." : "What can’t you do without? Three things are plenty."}</Empty>}
          {mine.musts.length < 8 && <form className="must-add" onSubmit={(event) => { event.preventDefault(); if (must.trim()) setMusts([...mine.musts, { text: must.trim(), met: null }]); setMust(""); }}><input aria-label="Something it must have" placeholder={seller ? "Such as: a new home first" : "Such as: a fenced yard"} value={must} maxLength={90} onChange={(event) => setMust(event.target.value)} /><button className="dbtn">Add</button></form>}
        </Card>
        <Card title="What would move your line">
          {levers(x).length ? <ul className="fact-list levers">{levers(x).map((item) => <li key={item.name}><span>{item.name}</span><b>{item.by > 0 ? "+" : "−"}{money(Math.abs(item.by))}</b></li>)}</ul> : <Empty>{real.line === null ? "Set your line first." : "Right now similar homes hold your line, so money alone doesn’t move it."}</Empty>}
          {desk.agency && real.line !== null && (
            <div className="send-line">
              {sent && <p className="sub">{answer === "go" ? `You said yes to ${money(counter!.price)}. ${agent} takes it from here.` : answer === "hold" ? `You’re holding your line. ${agent} is going back with it.` : `${agent} has your line of ${money(sent.line)}${counter ? "" : " and is working on it"}.`}</p>}
              {(!sent || sent.line !== real.line) && <button className="dbtn main" disabled={sending || real.answer === "never"} onClick={async () => { setSending(true); await tools.act({ do: "decision.save", ...mine }); await tools.act({ do: "decision.send", line: real.line, price: p.price, hold: real.hold }, `${agent} has your line`); setSending(false); }}><Glyph name="send" />{sent ? "Send my new line" : `Send my line to ${agent}`}</button>}
              <p className="sub">{agent} sees the line and what sets it. Your limit and your list stay with you.</p>
            </div>
          )}
        </Card>
      </div>
      <p className="sub">{advisor(advisorOf(desk)).name} works this out from the numbers above and nothing else. It isn’t financial advice or an appraisal, so check with your agent and a lender before you sign.</p>
    </>
  );
}
