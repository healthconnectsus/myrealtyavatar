"use client";

import { useEffect, useRef, useState } from "react";
import { advisor, type LineKey } from "@/lib/advisors";
import { job, money, short, takeHome } from "@/lib/money";
import type { Deck, Property, Work } from "@/lib/types";
import { Icon } from "./icon";
import { Stage, type StageHandle } from "./stage";
import { totals } from "./value-lab";

export type DeckData = { property: Omit<Property, "is_sample"> & { is_sample: boolean }; works: Work[]; deck: Deck; photos: { room: string; url: string }[] };
const keys: LineKey[] = ["deck_open", "deck_home", "deck_value", "deck_price", "deck_next"];
export const slideNames = ["Welcome", "The home", "What to improve", "Price", "Next steps"];

export function Slide({ data, index }: { data: DeckData; index: number }) {
  const { property: p, works, deck, photos } = data;
  const cover = photos[0];
  const sum = totals(works);
  const keep = takeHome(p.price, p.payoff, 5, 2);
  const most = Math.max(...works.flatMap((work) => [work.cost, job(work.id).adds]), 1);
  return (
    <section className={`slide s${index}`} aria-label={slideNames[index]}>
      {index === 0 && (
        <>
          {cover && <div className="slide-photo"><img src={cover.url} alt={cover.room} /></div>}
          <div className="slide-text">
            <p className="where">{p.address}, {p.city}</p>
            <h2>{deck.title}</h2>
            <p>{deck.intro}</p>
          </div>
        </>
      )}
      {index === 1 && (
        <>
          <div className="slide-text">
            <h2>{p.beds > 0 && `${p.beds} bedrooms, `}{p.baths > 0 && `${p.baths} baths, `}{p.sqft.toLocaleString("en-US")} square feet</h2>
            <p>{photos.length > 1 ? "The rooms buyers will talk about on the way home." : "Add photos of the rooms buyers will remember."}</p>
          </div>
          <div className="rooms">
            {(photos.length > 1 ? photos.slice(1, 5) : photos).map((photo) => (
              <figure key={photo.url}><img src={photo.url} alt={photo.room} /><figcaption>{photo.room}</figcaption></figure>
            ))}
          </div>
        </>
      )}
      {index === 2 && (
        <>
          <div className="slide-text">
            <h2>{!works.length ? "List it as it is" : sum.gain >= 0 ? `${money(sum.cost)} of work could add ${money(sum.adds)}` : "Improve it for comfort, not for the sale"}</h2>
            <p>{works.length ? "National averages from the 2025 Cost vs. Value report. We’ll confirm them with local quotes." : "No renovation is planned before the sale."}</p>
          </div>
          <div className="deck-bars">
            {works.map((work) => (
              <div key={work.id}>
                <b>{job(work.id).name}</b>
                <span className="track"><i className="cost" style={{ width: `${(work.cost / most) * 100}%` }} /></span><em>{short(work.cost)} cost</em>
                <span className="track"><i className="adds" style={{ width: `${(job(work.id).adds / most) * 100}%` }} /></span><em>{short(job(work.id).adds)} added</em>
              </div>
            ))}
          </div>
        </>
      )}
      {index === 3 && (
        <>
          <div className="slide-text">
            <p className="where">Suggested list price</p>
            <h2 className="figure">{money(p.price)}</h2>
            <p>{money(p.price / p.sqft)} per square foot. We’ll check it against the last three sales nearby.</p>
          </div>
          <dl className="net">
            <div><dt>Sale price</dt><dd>{money(p.price)}</dd></div>
            <div><dt>Commission, 5% example</dt><dd>−{money(keep.fee)}</dd></div>
            <div><dt>Closing costs, 2% example</dt><dd>−{money(keep.costs)}</dd></div>
            <div><dt>Mortgage payoff</dt><dd>−{money(keep.payoff)}</dd></div>
            <div className="last"><dt>You keep, before tax</dt><dd>{money(keep.net)}</dd></div>
          </dl>
        </>
      )}
      {index === 4 && (
        <>
          <div className="slide-text"><h2>What happens next</h2></div>
          <ol className="steps">{deck.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
          {cover && <div className="slide-photo"><img src={(photos[4] ?? cover).url} alt="" /></div>}
        </>
      )}
    </section>
  );
}

/** The presentation, with the advisor who presents it. */
export function DeckPlayer({ data, full = false, onClose }: { data: DeckData; full?: boolean; onClose?: () => void }) {
  const [at, setAt] = useState(0);
  const [talking, setTalking] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const stage = useRef<StageHandle>(null);
  const run = useRef(0);
  const who = advisor(data.deck.advisor);

  const halt = () => {
    run.current++;
    stage.current?.stop();
    setTalking(false);
  };
  const go = (next: number) => {
    halt();
    setAt(Math.max(0, Math.min(keys.length - 1, next)));
  };
  async function present() {
    const mine = ++run.current;
    setTalking(true);
    for (let i = at === keys.length - 1 ? 0 : at; i < keys.length; i++) {
      setAt(i);
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (mine !== run.current) return;
      const done = await stage.current?.say(keys[i]);
      if (!done || mine !== run.current) return mine === run.current ? setTalking(false) : undefined;
      await new Promise((resolve) => setTimeout(resolve, 1700));
      if (mine !== run.current) return;
    }
    setTalking(false);
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === "PageDown") go(at + 1);
      if (event.key === "ArrowLeft" || event.key === "PageUp") go(at - 1);
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <main className={`player ${full ? "full" : ""}`}>
      <div className="screen"><Slide key={at} data={data} index={at} /></div>
      <div className="print-all" aria-hidden="true">{keys.map((key, i) => <Slide key={key} data={data} index={i} />)}</div>
      <div className="presenter">
        <div className="presenter-arch arch"><Stage ref={stage} who={data.deck.advisor} scene="/house/living-soft.jpg" onLine={setLine} /></div>
        <div className="presenter-words">
          <b>{who.name}, AI advisor</b>
          <p aria-live="polite">{line ?? (at === 0 ? `${who.name} can walk you through these five slides.` : slideNames[at])}</p>
        </div>
        <div className="controls">
          <button className="btn hot" onClick={() => (talking ? halt() : present())}><Icon name={talking ? "stop" : "play"} />{talking ? "Stop" : `Let ${who.name} present`}</button>
          <button className="round" aria-label="Previous slide" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="prev" /></button>
          <span className="count">{at + 1} of {keys.length}</span>
          <button className="round" aria-label="Next slide" disabled={at === keys.length - 1} onClick={() => go(at + 1)}><Icon name="next" /></button>
          <button className="round" aria-label="Print or save as PDF" title="Print or save as PDF" onClick={() => window.print()}><Icon name="print" /></button>
          {onClose && <button className="round" aria-label="Close presentation" onClick={onClose}><Icon name="close" /></button>}
        </div>
      </div>
      {data.property.is_sample && <p className="sample-tag">Sample listing. The address, price and photos are invented.</p>}
    </main>
  );
}
