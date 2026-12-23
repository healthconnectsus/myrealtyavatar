"use client";

import { advisor } from "@/lib/advisors";
import { areas, last } from "@/lib/market";
import type { AdvisorId, Property } from "@/lib/types";
import { Icon } from "./icon";
import { AgainstArea, Leaning, Loading, marketNote, NoteButton, Rates, RentBuy, Sales, Sources, Trends, Values } from "./market-parts";
import type { MarketView } from "./use-market";
import type { Tools } from "./workspace";

export function MarketTab({ home, view, who, tools, onNote }: { home: Property; view: MarketView; who: AdvisorId; tools: Tools; onNote: (title: string, body: string) => void }) {
  const { market, failed, area, setArea } = view;
  const ready = market && market.area.id === area ? market : null;
  return (
    <>
      <h1>{home.mode === "buyer" ? "What the market gives you" : "What you’re selling into"}</h1>
      <label className="area-pick">Area
        <select value={area} onChange={(event) => setArea(event.target.value)}>{areas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      </label>
      {area === "US" && !/united states/i.test(home.city) && <p className="hint">We don’t have figures for {home.city} by itself, so these cover the whole country. Pick a metro area if one is close.</p>}
      {!ready ? <Loading failed={failed} /> : (
        <>
          <Leaning market={ready} mode={home.mode} />
          <div className="row">
            <button className="btn" onClick={() => tools.say("market")}><Icon name="sound" />How {advisor(who).name} reads it</button>
            <NoteButton onClick={() => onNote("Market figures", marketNote(ready, home))} />
          </div>
          <section className="block"><h2>Prices and trends</h2><Trends market={ready} /><Values market={ready} /></section>
          <section className="block"><h2>This home against the area</h2><AgainstArea market={ready} home={home} /></section>
          <section className="block"><h2>Sales nearby</h2><Sales home={home} /></section>
          {last(ready.national.rate30) && <section className="block"><h2>Interest rates</h2><Rates market={ready} home={home} /></section>}
          <section className="block"><h2>{home.mode === "buyer" ? "Rent or buy" : "Sell it, or rent it out"}</h2><RentBuy market={ready} home={home} /></section>
          <Sources market={ready} />
        </>
      )}
    </>
  );
}
