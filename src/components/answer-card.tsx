"use client";

import { useState } from "react";
import { checklist, shots, type CardKind } from "@/lib/expert";
import { catalogue, money, payment, SAMPLE_RATE, takeHome } from "@/lib/money";
import type { Property } from "@/lib/types";

function Range({ label, value, set, min, max, step, show }: { label: string; value: number; set: (value: number) => void; min: number; max: number; step: number; show: string }) {
  return (
    <label className="range">
      <span>{label}</span><b>{show}</b>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => set(Number(event.target.value))} />
    </label>
  );
}

const Row = ({ name, value, strong }: { name: string; value: string; strong?: boolean }) => <div className={strong ? "strong" : ""}><dt>{name}</dt><dd>{value}</dd></div>;

export function AnswerCard({ kind, home, onTab, onNote }: { kind: CardKind; home: Property; onTab: (tab: "value" | "team" | "photos") => void; onNote: (title: string, body: string) => void }) {
  const per = home.price / home.sqft;
  const [comps, setComps] = useState(Math.round(per * 0.97));
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(SAMPLE_RATE);
  const [fee, setFee] = useState(5);
  const [ticked, setTicked] = useState<string[]>([]);
  const [wants, setWants] = useState(["", "", ""]);

  if (kind === "price") {
    const fair = comps * home.sqft;
    const gap = home.price - fair;
    return (
      <div className="answer">
        <Range label="Nearby homes sold for" value={comps} set={setComps} min={Math.round(per * 0.6)} max={Math.round(per * 1.4)} step={1} show={`${money(comps)} a sq ft`} />
        <dl>
          <Row name={home.mode === "seller" ? "Your price" : "Asking price"} value={`${money(home.price)} (${money(per)} a sq ft)`} />
          <Row name="At the nearby rate" value={money(fair)} />
          <Row strong name={gap >= 0 ? "Above the neighbors by" : "Below the neighbors by"} value={money(Math.abs(gap))} />
        </dl>
        <p className="hint">This demo has no live sales data. Take the rate from three recent sales of a similar size and condition.</p>
      </div>
    );
  }
  if (kind === "payment") {
    const loan = home.price * (1 - down / 100);
    return (
      <div className="answer">
        <Range label="Down payment" value={down} set={setDown} min={3} max={60} step={1} show={`${down}% · ${money((home.price * down) / 100)}`} />
        <Range label="Interest rate" value={rate} set={setRate} min={3} max={10} step={0.05} show={`${rate.toFixed(2)}%`} />
        <dl>
          <Row name="Loan, 30 years fixed" value={money(loan)} />
          <Row strong name="Principal and interest" value={`${money(payment(loan, rate))} a month`} />
        </dl>
        <p className="hint">Starts at Freddie Mac’s average of 7.15% for December 17, 2026. Property tax, insurance and association fees come on top.</p>
      </div>
    );
  }
  if (kind === "net") {
    const keep = takeHome(home.price, home.payoff, fee, 2);
    return (
      <div className="answer">
        <Range label="Commission" value={fee} set={setFee} min={0} max={8} step={0.25} show={`${fee}%`} />
        <dl>
          <Row name="Sale price" value={money(home.price)} />
          <Row name="Commission" value={`−${money(keep.fee)}`} />
          <Row name="Closing costs, 2% example" value={`−${money(keep.costs)}`} />
          <Row name="Mortgage payoff" value={`−${money(keep.payoff)}`} />
          <Row strong name="You keep, before tax" value={money(keep.net)} />
        </dl>
        <p className="hint">Commission is negotiable. Change the price and the payoff in the home’s details.</p>
      </div>
    );
  }
  if (kind === "offer")
    return (
      <div className="answer">
        <dl>
          <Row name="Asking price" value={money(home.price)} />
          <Row name="3% under" value={money(home.price * 0.97)} />
          <Row name="5% under" value={money(home.price * 0.95)} />
          <Row name="Each 1% is worth" value={money(home.price * 0.01)} />
        </dl>
        <p className="hint">These are steps to talk through, not a recommendation. Your agent knows how many other offers there are.</p>
      </div>
    );
  if (kind === "works")
    return (
      <div className="answer">
        <dl>{[...catalogue].sort((a, b) => b.adds / b.cost - a.adds / a.cost).slice(0, 4).map((item) => <Row key={item.id} name={item.name} value={`${Math.round((item.adds / item.cost) * 100)}% back`} />)}</dl>
        <p className="hint">National averages, 2025 Cost vs. Value report.</p>
        <button className="btn" onClick={() => onTab("value")}>Try it on this home</button>
      </div>
    );
  if (kind === "checklist" || kind === "staging") {
    const list = kind === "checklist" ? checklist : shots;
    return (
      <div className="answer">
        <ul className="ticks">
          {list.map(([name, what]) => (
            <li key={name}><label><input type="checkbox" checked={ticked.includes(name)} onChange={() => setTicked(ticked.includes(name) ? ticked.filter((entry) => entry !== name) : [...ticked, name])} /><span><b>{name}</b>{what}</span></label></li>
          ))}
        </ul>
        <button
          className="btn"
          onClick={() => {
            const left = list.filter(([name]) => !ticked.includes(name)).map(([name]) => name);
            onNote(kind === "checklist" ? "Tour checklist" : "Photo day checklist", `${ticked.length ? `Done: ${ticked.join(", ")}. ` : ""}${left.length ? `Still to check: ${left.join(", ")}.` : "Everything is checked."}`);
          }}
        >
          Save as a note
        </button>
      </div>
    );
  }
  if (kind === "decide")
    return (
      <form
        className="answer"
        onSubmit={(event) => {
          event.preventDefault();
          onNote(home.mode === "seller" ? "What the sale must do" : "Our three must-haves", wants.filter((want) => want.trim()).map((want, i) => `${i + 1}. ${want.trim()}`).join("\n"));
        }}
      >
        {wants.map((want, i) => (
          <input key={i} aria-label={`Number ${i + 1}`} placeholder={(home.mode === "seller" ? ["Move by June", "Clear at least $450,000", "No work on weekends"] : ["A bedroom on the ground floor", "Under 35 minutes to work", "Room for a garden"])[i]} maxLength={120} value={want} required={i === 0} onChange={(event) => setWants(wants.map((entry, j) => (j === i ? event.target.value : entry)))} />
        ))}
        <button className="btn">Save as a note</button>
      </form>
    );
  if (kind === "team") return <div className="answer"><button className="btn" onClick={() => onTab("team")}>Invite someone</button></div>;
  return null;
}
