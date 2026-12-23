"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { advisors } from "@/lib/advisors";
import type { Deck, HomeState, Work } from "@/lib/types";
import { DeckPlayer, Slide, slideNames, type DeckData } from "./deck-player";
import { Icon } from "./icon";
import { copy } from "./team-tab";
import { call, useSynced } from "./use-home";
import type { Tools } from "./workspace";

export function DeckTab({ home, works, tools }: { home: HomeState; works: Work[]; tools: Tools }) {
  const [deck, setDeck] = useSynced<Deck>(home.deck, (value) => tools.act(() => call("/api/home", "PATCH", { deck: value })));
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const shared = home.photos.filter((photo) => photo.shared);
  const picked = deck.photos.map((id) => shared.find((photo) => photo.id === id)).filter((photo) => photo !== undefined);
  const data: DeckData = { property: home.property, works, deck, photos: (picked.length ? picked : shared).slice(0, 6) };
  const chosen = picked.length ? deck.photos : shared.slice(0, 6).map((photo) => photo.id);
  const link = () => `${location.origin}/p/${home.deckToken}`;

  return (
    <>
      <h1>{home.property.mode === "seller" ? "The seller’s presentation" : "Present this home"}</h1>
      <div className="deck-preview">
        <Slide data={data} index={at} />
        <div className="deck-dots" role="group" aria-label="Slides">{slideNames.map((name, i) => <button key={name} aria-pressed={i === at} onClick={() => setAt(i)}>{name}</button>)}</div>
      </div>
      <div className="row">
        <button className="btn hot" onClick={() => { tools.hush(); setPlaying(true); }}><Icon name="play" />Present</button>
        {home.deckPublished ? (
          <>
            <button className="btn" onClick={() => copy(link(), tools, "Presentation link copied")}><Icon name="link" />Copy the link</button>
            <button className="link" onClick={() => tools.act(() => call("/api/home", "PATCH", { published: false }), "The link no longer works")}>Take offline</button>
          </>
        ) : (
          <button className="btn" onClick={() => tools.act(() => call("/api/home", "PATCH", { deck, works, published: true }), "Published. Copy the link to send it.")}><Icon name="link" />Publish a link</button>
        )}
      </div>
      <p className="hint">Anyone with the published link can see these five slides, including the price and the mortgage payoff. Notes are never included.</p>
      <div className="deck-form">
        <label className="field">Title<input value={deck.title} maxLength={70} onFocus={() => setAt(0)} onChange={(event) => setDeck({ ...deck, title: event.target.value })} /></label>
        <label className="field">Opening line<textarea rows={2} value={deck.intro} maxLength={220} onFocus={() => setAt(0)} onChange={(event) => setDeck({ ...deck, intro: event.target.value })} /></label>
        <fieldset>
          <legend>Next steps</legend>
          {[0, 1, 2].map((i) => <input key={i} aria-label={`Step ${i + 1}`} value={deck.steps[i] ?? ""} maxLength={90} onFocus={() => setAt(4)} onChange={(event) => setDeck({ ...deck, steps: [0, 1, 2].map((j) => (j === i ? event.target.value : deck.steps[j] ?? "")) })} />)}
        </fieldset>
        <fieldset>
          <legend>Photos, up to six. The first one opens the presentation.</legend>
          <div className="pick-photos">
            {shared.map((photo) => {
              const order = chosen.indexOf(photo.id);
              return (
                <button type="button" key={photo.id} aria-pressed={order >= 0} aria-label={photo.room || "Photo"} onClick={() => { const next = order >= 0 ? chosen.filter((id) => id !== photo.id) : [...chosen, photo.id].slice(-6); if (next.length) setDeck({ ...deck, photos: next }); }}>
                  <img src={photo.url} alt="" />{order >= 0 && <i>{order + 1}</i>}
                </button>
              );
            })}
          </div>
          <p className="hint">Only photos you share with the team can be used.</p>
        </fieldset>
        <fieldset>
          <legend>Who presents it</legend>
          <div className="pick-advisor">{advisors.map((item) => <button type="button" key={item.id} aria-pressed={deck.advisor === item.id} onClick={() => setDeck({ ...deck, advisor: item.id })}><img src={`/avatar/${item.id}.jpg`} alt="" />{item.name}</button>)}</div>
        </fieldset>
      </div>
      {playing && createPortal(<div className="player-over"><DeckPlayer data={data} onClose={() => setPlaying(false)} /></div>, document.body)}
    </>
  );
}
