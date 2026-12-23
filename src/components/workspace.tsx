"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { advisor, advisors, lineText, type LineKey } from "@/lib/advisors";
import { answer, suggestions, type Answer } from "@/lib/expert";
import { money } from "@/lib/money";
import type { AdvisorId, Event, HomeState, Property, Work } from "@/lib/types";
import { AnswerCard } from "./answer-card";
import { DeckTab } from "./deck-tab";
import { MarketTab } from "./market-tab";
import { useMarket } from "./use-market";
import { Icon, type IconName } from "./icon";
import { NotesTab } from "./notes-tab";
import { PhotosTab } from "./photos-tab";
import { Stage, type StageHandle } from "./stage";
import { ago, Face, TeamTab } from "./team-tab";
import { call, useHome, useSynced } from "./use-home";
import { totals, ValueLab } from "./value-lab";

export type Tab = "talk" | "market" | "notes" | "photos" | "value" | "team" | "deck";
const tabs: [Tab, string, IconName][] = [
  ["talk", "Talk", "talk"], ["market", "Market", "trend"], ["notes", "Notes", "mic"], ["photos", "Photos", "photo"], ["value", "Value", "hammer"], ["team", "Team", "team"], ["deck", "Present", "deck"],
];
export type Tools = {
  /** Runs a change, reads the home again, and says what went wrong if it failed. True when it worked. */
  act: (change: () => Promise<unknown>, done?: string) => Promise<boolean>;
  toast: (text: string) => void;
  say: (key: LineKey) => void;
  hush: () => void;
  mood: (state: "listening" | "thinking" | null) => void;
};
const eventText = (event: Event) => (event.kind === "note" ? `${event.author} shared a note: ${event.text}` : event.kind === "message" ? `${event.author}: ${event.text}` : `${event.author} ${event.text}`);

export function Workspace() {
  const [notice, setNotice] = useState<{ text: string; tab?: Tab } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((text: string, tab?: Tab) => {
    clearTimeout(noticeTimer.current);
    setNotice({ text, tab });
    noticeTimer.current = setTimeout(() => setNotice(null), 5000);
  }, []);
  const { home, error, refresh } = useHome((events) => {
    const text = events.length === 1 ? eventText(events[0]) : `${events.length} new updates from your team`;
    toast(text, "team");
    if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification(home?.property.address ?? "MyRealtyAvatar", { body: text, icon: "/brand/icon.png" });
  });
  if (!home)
    return (
      <main className="opening">
        <img src="/brand/logo-light.webp" alt="MyRealtyAvatar" />
        {error ? <><p role="alert">{error}</p><button className="btn" onClick={() => location.reload()}>Try again</button></> : <p>Opening the front door…</p>}
      </main>
    );
  return <Rooms home={home} refresh={refresh} toast={toast} notice={notice} clear={() => setNotice(null)} />;
}

function Rooms({ home, refresh, toast, notice, clear }: { home: HomeState; refresh: () => Promise<void>; toast: (text: string, tab?: Tab) => void; notice: { text: string; tab?: Tab } | null; clear: () => void }) {
  const [tab, setTab] = useState<Tab>("talk");
  const [who, setWho] = useState<AdvisorId>("nina");
  const [muted, setMuted] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [met, setMet] = useState(false);
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<{ question: string; answer: Answer; who: AdvisorId; id: number }[]>([]);
  const [recordNow, setRecordNow] = useState(false);
  const [editing, setEditing] = useState(false);
  const stage = useRef<StageHandle>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { property, members, events, me } = home;
  const view = useMarket(property.city);
  const market = view.market?.area.id === view.area ? view.market : null;
  const unread = events.filter((event) => !event.mine && event.id > me.seen).length;

  useEffect(() => {
    const picked = new URLSearchParams(location.search).get("with") ?? localStorage.getItem("advisor");
    if (advisors.some((item) => item.id === picked)) setWho(picked as AdvisorId);
    const room = new URLSearchParams(location.search).get("tab"); // a link from the dashboard
    if (tabs.some(([id]) => id === room)) setTab(room as Tab);
    if (new URLSearchParams(location.search).has("edit")) setEditing(true);
  }, []);
  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ""}${property.address} | MyRealtyAvatar`;
  }, [unread, property.address]);
  useEffect(() => {
    if (tab === "team" && unread) call("/api/seen", "POST").then(refresh).catch(() => {});
  }, [tab, unread, refresh]);

  const say = (key: LineKey) => {
    setMet(true);
    stage.current?.say(key);
  };
  const tools: Tools = {
    toast,
    say,
    hush: () => stage.current?.stop(),
    mood: (state) => stage.current?.mood(state),
    act: async (change, done) => {
      try {
        await change();
        await refresh();
        if (done) toast(done);
        return true;
      } catch (problem) {
        toast((problem as Error).message);
        return false;
      }
    },
  };
  const open = (next: Tab) => {
    setTab(next);
    if (next === tab) return;
    panel.current?.scrollTo({ top: 0 });
    if (matchMedia("(max-width: 860px)").matches) window.scrollTo({ top: 0, behavior: "instant" });
  };
  const ask = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const result = answer(clean, property.mode);
    setChat((list) => [...list, { question: clean, answer: result, who, id: Date.now() }]);
    setQuestion("");
    open("talk");
    say(result.line);
  };
  const saveNote = async (title: string, body: string) => {
    const form = new FormData();
    form.set("title", title);
    form.set("body", body);
    if (await tools.act(() => call("/api/notes", "POST", form), "Saved to your private notes")) say("noted");
  };
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const wanted = new URLSearchParams(location.search);
    const first = wanted.get("ask") ?? sessionStorage.getItem("ask");
    sessionStorage.removeItem("ask");
    if (!first) return;
    history.replaceState(null, "", "/home");
    const result = answer(first.slice(0, 240), property.mode);
    setChat([{ question: first.slice(0, 240), answer: result, who: advisor(wanted.get("with") as AdvisorId).id, id: Date.now() }]);
  }, [property.mode]);
  const chooseAdvisor = (id: AdvisorId) => {
    stage.current?.stop();
    localStorage.setItem("advisor", id);
    setWho(id);
    setMet(false);
  };
  const [works, setWorks] = useSynced<Work[]>(home.works, (value) => tools.act(() => call("/api/home", "PATCH", { works: value })));
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chat.length) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [chat.length]);

  return (
    <div className="ws" data-tab={tab}>
      <header className="ws-top">
        <Link href="/" className="ws-logo"><img src="/brand/logo.webp" alt="MyRealtyAvatar" /></Link>
        <button className="ws-home" onClick={() => setEditing(true)} title="Edit the home’s details">
          <b>{property.address}</b><span>{money(property.price)} · {property.beds > 0 && `${property.beds} bd · `}{property.baths > 0 && `${property.baths} ba · `}{property.sqft.toLocaleString("en-US")} sq ft</span><Icon name="pencil" />
        </button>
        <div className="switch" role="group" aria-label="Your side">
          {(["buyer", "seller"] as const).map((mode) => (
            <button key={mode} aria-pressed={property.mode === mode} onClick={() => { setChat([]); tools.act(() => call("/api/home", "PATCH", { mode })); }}>{mode === "buyer" ? "Buying" : "Selling"}</button>
          ))}
        </div>
        <button className="ws-team" onClick={() => open("team")} aria-label={`Team, ${members.length} people${unread ? `, ${unread} new updates` : ""}`}>
          <span className="faces">{members.slice(0, 4).map((member) => <Face key={member.id} member={member} />)}</span>
          {unread > 0 && <span className="badge">{unread}</span>}
        </button>
      </header>

      <div className="ws-main">
        <section className="ws-stage" aria-label="Your advisor">
          <div className="ws-portrait">
            <Stage ref={stage} who={who} scene={property.mode === "buyer" ? "/house/living-soft.jpg" : "/house/kitchen-soft.jpg"} muted={muted} onLine={setLine} />
            <div className="ws-over">
              <div className="ws-who">
                <b>{advisor(who).name}</b><span>AI advisor · {advisor(who).focus}</span>
              </div>
              <div className="pickers" role="group" aria-label="Change advisor">
                {advisors.map((item) => <button key={item.id} aria-pressed={item.id === who} aria-label={item.name} title={`${item.name}: ${item.focus}`} onClick={() => chooseAdvisor(item.id)}><img src={`/avatar/${item.id}.jpg`} alt="" /></button>)}
              </div>
            </div>
            {!met && !line && <button className="ws-hello" onClick={() => say("hello")}><Icon name="play" />Meet {advisor(who).name}</button>}
            {line && <p className="ws-line" aria-live="polite">{line}</p>}
          </div>
          <button className="round ws-mute" aria-pressed={muted} aria-label={muted ? "Turn the voice on" : "Turn the voice off"} onClick={() => { if (!muted) stage.current?.stop(); setMuted(!muted); }}><Icon name={muted ? "mute" : "sound"} /></button>
          <form className="ask" onSubmit={(event) => { event.preventDefault(); ask(question); }}>
            <button type="button" className="ask-note" onClick={() => { stage.current?.stop(); open("notes"); setRecordNow(true); }}><Icon name="mic" />Record a note</button>
            <input aria-label={`Ask ${advisor(who).name}`} placeholder={`Ask ${advisor(who).name}…`} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={240} enterKeyHint="send" />
            <button className="round send" aria-label="Ask"><Icon name="send" /></button>
          </form>
        </section>

        <section className="ws-panel">
          <nav className="ws-tabs" aria-label="Tools">
            {tabs.map(([id, name, icon]) => (
              <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => open(id)}>
                <Icon name={icon} /><span>{name}</span>{id === "team" && unread > 0 && <i>{unread}</i>}
              </button>
            ))}
          </nav>
          <div className="ws-room" ref={panel}>
            {tab === "talk" && (
              <>
                <h1>{property.mode === "buyer" ? "Is this the right home?" : "Ready to sell, or not yet?"}</h1>
                {chat.length === 0 && (
                  <>
                    <p className="lead">{property.mode === "buyer" ? "Ask about sales, trends, rates or rents. Every answer comes with its numbers." : "Ask about sales, trends, rates or repairs. Every answer comes with its numbers."}</p>
                    <Link className="walk-in" href={`/decide?with=${who}`}><img src="/house/front.webp" alt="" /><span><b>Walk through and decide</b>Five rooms, two sides, your answer. It takes about four minutes.</span><Icon name="send" /></Link>
                    <Latest events={events} onTeam={() => open("team")} />
                  </>
                )}
                {chat.map((entry) => (
                  <article key={entry.id} className="turn">
                    <p className="asked">{entry.question}</p>
                    <div className="told"><img src={`/avatar/${entry.who}.jpg`} alt="" /><p>{lineText(entry.who, entry.answer.line)}</p></div>
                    <AnswerCard
                      kind={entry.answer.card}
                      home={property}
                      onTab={open}
                      market={market}
                      failed={view.failed}
                      onNote={saveNote}
                    />
                  </article>
                ))}
                <div className="chips">{suggestions[property.mode].filter((text) => !chat.some((entry) => entry.question === text)).map((text) => <button key={text} onClick={() => ask(text)}>{text}</button>)}</div>
                <div ref={end} />
                <p className="hint">{advisor(who).name}’s answers in this demo are prepared ones. They don’t replace an agent, an inspector or a lender.</p>
              </>
            )}
            {tab === "market" && <MarketTab home={property} view={view} who={who} tools={tools} onNote={saveNote} />}
            {tab === "notes" && <NotesTab home={home} tools={tools} recordNow={recordNow} onRecording={() => setRecordNow(false)} />}
            {tab === "photos" && <PhotosTab home={home} tools={tools} />}
            {tab === "value" && (
              <>
                <h1>Which work pays back?</h1>
                <p className="lead">Pick the projects you’re thinking about and set what they’d cost here.</p>
                <ValueLab works={works} price={property.price} onChange={setWorks} />
                <div className="row">
                  <button className="btn hot" disabled={!works.length} onClick={() => tools.act(() => call("/api/home", "PATCH", { works, share: "works", text: `updated the renovation plan: ${money(totals(works).cost)} of work, ${money(totals(works).adds)} added at resale` }), "Your team can see the plan").then((ok) => ok && say("shared"))}>Share with the team</button>
                  <button className="btn" onClick={() => say("reno")}><Icon name="sound" />What would {advisor(who).name} do?</button>
                </div>
              </>
            )}
            {tab === "team" && <TeamTab home={home} tools={tools} />}
            {tab === "deck" && <DeckTab home={home} works={works} tools={tools} />}
          </div>
        </section>
      </div>
      {notice && <button className="toast" role="status" onClick={() => { if (notice.tab) open(notice.tab); clear(); }}>{notice.text}</button>}
      {editing && <HomeDialog property={property} owner={me.is_owner} tools={tools} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Latest({ events, onTeam }: { events: Event[]; onTeam: () => void }) {
  return (
    <button className="latest" onClick={onTeam}>
      <b>Latest from your team</b>
      {events.slice(0, 2).map((event) => <span key={event.id}>{event.mine ? eventText({ ...event, author: "You" }) : eventText(event)}<time>{ago(event.created_at)}</time></span>)}
    </button>
  );
}

function HomeDialog({ property, owner, tools, onClose }: { property: Property; owner: boolean; tools: Tools; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState({ ...property });
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const number = (key: "price" | "beds" | "baths" | "sqft" | "payoff", label: string, step = 1) => (
    <label className="field">{label}<input type="number" min={0} step={step} required inputMode="decimal" value={Number.isNaN(value[key]) ? "" : value[key]} onChange={(event) => setValue({ ...value, [key]: event.target.valueAsNumber })} /></label>
  );
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current?.close()} aria-labelledby="home-title">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await tools.act(() => call("/api/home", "PATCH", { property: value }), "Home details saved")) dialog.current?.close();
        }}
      >
        <div className="dialog-top"><h2 id="home-title">Home details</h2><button type="button" className="round" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button></div>
        <p className="lead">Use the sample, or enter a home you’re looking at.</p>
        <label className="field">Street address<input value={value.address} maxLength={80} required onChange={(event) => setValue({ ...value, address: event.target.value })} /></label>
        <label className="field">City, state and ZIP<input value={value.city} maxLength={80} required onChange={(event) => setValue({ ...value, city: event.target.value })} /></label>
        <div className="three">{number("beds", "Bedrooms")}{number("baths", "Baths", 0.5)}{number("sqft", "Square feet")}</div>
        <div className="two">{number("price", "Price ($)")}{number("payoff", "Mortgage payoff ($)")}</div>
        <button className="btn hot">Save details</button>
      </form>
      <div className="dialog-end">
        <p className="hint">{owner ? "Everything in this demo home is deleted 14 days after you opened it. You can also delete it now." : "You joined this home with an invitation."} <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
        <button
          className="link danger"
          onClick={async () => {
            if (!sure) return setSure(true);
            try {
              await call("/api/home", "DELETE");
              location.href = "/";
            } catch (problem) {
              tools.toast((problem as Error).message);
            }
          }}
        >
          {owner ? (sure ? "Yes, delete everything for the whole team" : "Delete this demo home") : sure ? "Yes, leave and delete my notes and photos" : "Leave this team"}
        </button>
      </div>
    </dialog>
  );
}
