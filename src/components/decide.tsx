"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { advisor, advisors, lineText, type LineKey } from "@/lib/advisors";
import { feelings, finished, jobsFor, ownership, rooms, roundIds, roundNames, rounds, verdict, waiting, type Answers, type Decision, type Feeling, type Point, type Round } from "@/lib/decide";
import { last } from "@/lib/market";
import { money, payment, SAMPLE_RATE, short, takeHome } from "@/lib/money";
import type { AdvisorId, HomeState } from "@/lib/types";
import { carry, readGrade, topicNames } from "@/lib/grasp";
import { GradeRing } from "./check";
import { Icon } from "./icon";
import { NO_ROOM, Stage, type StageHandle } from "./stage";
import { call, useHome } from "./use-home";
import { useMarket } from "./use-market";

type Step = { act: "walk"; at: number } | { act: "case"; at: number } | { act: "years" } | { act: "answer" };
const acts = [["walk", "Walk"], ["case", "Both sides"], ["years", "Years"], ["answer", "Your answer"]] as const;

export function Decide() {
  const { home, error, refresh } = useHome(() => {});
  const [decision, setDecision] = useState<Decision | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(async () => setDecision(await call("/api/decision", "GET")), []);
  const mode = home?.property.mode;
  useEffect(() => {
    if (mode) load().catch((reason) => setProblem(reason.message));
  }, [mode, load]);
  // After a switch between buying and selling, wait for the answers that belong to the new side.
  if (!home || !decision || decision.answers.mode !== mode)
    return (
      <main className="dk dk-wait">
        <img src="/brand/logo-light.webp" alt="MyRealtyAvatar" />
        {error || problem ? <><p role="alert">{error || problem}</p><button className="btn" onClick={() => location.reload()}>Try again</button></> : <p>Opening the front door…</p>}
      </main>
    );
  return <Walk key={mode} home={home} decision={decision} load={load} refresh={refresh} />;
}

function Walk({ home, decision, load, refresh }: { home: HomeState; decision: Decision; load: () => Promise<void>; refresh: () => Promise<void> }) {
  const { property } = home;
  const mode = property.mode;
  const [answers, setAnswers] = useState<Answers>({ ...decision.answers, mode });
  const [step, setStep] = useState<Step>(decision.done ? { act: "answer" } : { act: "walk", at: 0 });
  const [who, setWho] = useState<AdvisorId>("nina");
  const [muted, setMuted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState("");
  const guide = useRef<StageHandle>(null);
  const { market, failed } = useMarket(property.city);
  const rate = (market && last(market.national.rate30)?.[1]) || SAMPLE_RATE;

  useEffect(() => {
    const picked = new URLSearchParams(location.search).get("with") ?? localStorage.getItem("advisor");
    if (advisors.some((item) => item.id === picked)) setWho(picked as AdvisorId);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const act = step.act;
  const line: LineKey | null = step.act === "walk" ? rooms[step.at].line : step.act === "years" ? "w_years" : step.act === "answer" ? "w_verdict" : null;
  const spoken = useRef(false); // browsers only allow sound after the first tap
  useEffect(() => {
    if (!line || !spoken.current) return;
    const timer = setTimeout(() => guide.current?.say(line), 650);
    return () => clearTimeout(timer);
  }, [line]);

  const save = (next: Answers) => {
    setAnswers(next);
    call("/api/decision", "PUT", { answers: next })
      .then(() => (finished(next) ? load() : undefined))
      .catch((reason) => setNotice(reason.message));
  };
  const go = (next: Step) => {
    guide.current?.stop();
    spoken.current = true;
    setStep(next);
    window.scrollTo(0, 0);
  };
  const feel = (feeling: Feeling) => {
    if (step.act !== "walk" || leaving) return;
    save({ ...answers, rooms: { ...answers.rooms, [rooms[step.at].id]: feeling } });
    setLeaving(true);
    spoken.current = true;
    guide.current?.stop();
    const next: Step = step.at < rooms.length - 1 ? { act: "walk", at: step.at + 1 } : { act: "case", at: 0 };
    setTimeout(() => {
      setLeaving(false);
      setStep(next);
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 150 : 950);
  };
  const picture = (at: number) => {
    const room = rooms[at];
    const own = home.photos.find((photo) => room.match.test(photo.room) && !photo.url.startsWith("/house/"));
    return own ? { url: own.url, own: true } : { url: room.id === "front" ? "/house/front.webp" : `/house/${room.id}-wide.webp`, own: false };
  };

  const jobs = jobsFor(answers);
  const extra = jobs.reduce((sum, item) => sum + item.cost, 0);
  const full = property.price + extra;
  const list = useMemo(() => (market ? rounds(property, answers, market) : []), [market, property, answers]);
  const done = { walk: rooms.every((room) => answers.rooms[room.id]), case: roundIds[mode].every((id) => answers.rounds[id]) };
  const allowed = { walk: true, case: done.walk, years: done.walk && done.case, answer: done.walk && done.case };

  return (
    <main className={`dk at-${act}`}>
      <header className="dk-top">
        <Link href="/home" className="dk-logo"><img src="/brand/logo-light.webp" alt="MyRealtyAvatar, back to the demo home" /></Link>
        <nav aria-label="Steps">
          {acts.map(([id, name]) => <button key={id} aria-current={act === id ? "step" : undefined} disabled={!allowed[id]} onClick={() => go(id === "walk" || id === "case" ? { act: id, at: 0 } : { act: id })}>{name}</button>)}
        </nav>
        <button className="round" aria-pressed={muted} aria-label={muted ? "Turn the voices on" : "Turn the voices off"} onClick={() => { if (!muted) guide.current?.stop(); setMuted(!muted); }}><Icon name={muted ? "mute" : "sound"} /></button>
        <Link href="/home" className="round" aria-label="Leave the walk"><Icon name="close" /></Link>
      </header>

      {step.act === "walk" && (
        <>
          {/* The next room already stands behind this one, so the camera walks out of one straight into the other. */}
          {[step.at, step.at + 1].filter((at) => rooms[at]).map((at) => <div key={at} className={`dk-room ${at > step.at ? "next" : leaving ? "going" : at === 0 ? "first" : ""}`} style={{ transformOrigin: rooms[at].door }} aria-hidden={at > step.at}><img src={picture(at).url} alt={at > step.at ? "" : rooms[at].name} /></div>)}
          <Price seller={mode === "seller"} base={mode === "seller" ? takeHome(property.price, property.payoff, 5, 2).net : property.price} now={mode === "seller" ? takeHome(property.price, property.payoff, 5, 2).net - extra : full} pay={mode === "buyer" ? payment(property.price * 0.8, rate) : null} />
          <section className={`dk-ask ${leaving ? "going" : ""}`} aria-live="polite">
            <p className="dk-place">{rooms[step.at].name}<span>{step.at + 1} of {rooms.length}</span></p>
            <h1>{lineText(who, rooms[step.at].line)}</h1>
            <div className="dk-feel">
              {(["love", "ok", "change"] as const).map((feeling) => <button key={feeling} aria-pressed={answers.rooms[rooms[step.at].id] === feeling} disabled={leaving} onClick={() => feel(feeling)}>{feelings[mode][feeling]}</button>)}
            </div>
            <p className="dk-small">
              {!picture(step.at).own && !property.is_sample && "Sample photo. Add your own in Photos. "}
              {rooms[step.at].job ? `Changing it adds the average cost of one job here: ${jobName(step.at)}.` : "There’s no average price for this room, so it won’t change the total."}
            </p>
            <button className="dk-hear" onClick={() => { spoken.current = true; guide.current?.say(rooms[step.at].line); }}><Icon name="sound" />Hear {advisor(who).name}</button>
          </section>
        </>
      )}

      {step.act === "case" && (list.length ? <Debate key={step.at} round={list[step.at]} at={step.at} count={list.length} answers={answers} muted={muted} seller={mode === "seller"} onPoint={(point) => {
        const next = { ...answers, rounds: { ...answers.rounds, [list[step.at].id]: point } };
        save(next);
        setTimeout(() => go(step.at < list.length - 1 ? { act: "case", at: step.at + 1 } : { act: "years" }), 1100);
      }} /> : <p className="dk-loading" role="status">{failed ? "The market figures didn’t load. Check your connection and reload the page." : "Getting both sides ready…"}</p>)}

      {step.act === "years" && <Years home={home} rate={rate} onNext={() => go({ act: "answer" })} />}
      {step.act === "answer" && <Answer home={home} answers={answers} decision={decision} rate={rate} list={list} load={load} refresh={refresh} say={setNotice} again={() => go({ act: "walk", at: 0 })} picture={picture} />}

      {step.act !== "case" && <div className={`dk-guide ${leaving ? "going" : ""}`}><Stage ref={guide} who={who} scene={NO_ROOM} muted={muted} /></div>}
      {notice && <p className="dk-notice" role="status">{notice}</p>}
    </main>
  );
}

const jobName = (at: number) => ({ front: "a new front door", kitchen: "a kitchen refresh", bedroom: "new windows", patio: "a wood deck", living: "" })[rooms[at].id];

/** Counts to its new value, so the person sees what their answer did. */
function useCount(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (from.current === value) return;
    const [start, began] = [from.current, performance.now()];
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / 700);
      from.current = start + (value - start) * (1 - (1 - t) ** 3);
      setShown(from.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // A slow phone may draw few frames, so the right amount is always there within a second.
    const end = setTimeout(() => setShown((from.current = value)), 900);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(end);
    };
  }, [value]);
  return Math.round(shown);
}

function Price({ base, now, pay, seller }: { base: number; now: number; pay: number | null; seller: boolean }) {
  const shown = useCount(now);
  const gap = Math.abs(now - base);
  return (
    <div className="dk-price">
      <span>{seller ? "What you’d keep" : "What it would really cost"}</span>
      <b>{money(shown)}</b>
      <small>{gap ? (seller ? `${money(gap)} goes into repairs` : `${money(base)} plus ${money(gap)} of changes`) : seller ? "After payoff, 5% commission and 2% costs" : "The asking price, so far"}</small>
      {pay !== null && <small>{money(pay)} a month for the loan, 20% down</small>}
    </div>
  );
}

/** Two advisors, one question. The side that makes the better point takes ground from the other. */
function Debate({ round, at, count, answers, muted, seller, onPoint }: { round: Round; at: number; count: number; answers: Answers; muted: boolean; seller: boolean; onPoint: (point: Point) => void }) {
  const yes = useRef<StageHandle>(null);
  const no = useRef<StageHandle>(null);
  const [turn, setTurn] = useState<"for" | "against" | null>(null);
  const [picked, setPicked] = useState<Point | null>(null);
  const before = Object.entries(answers.rounds).filter(([id]) => id !== round.id).map(([, point]) => point);
  const lead = [...before, picked].reduce((sum, point) => sum + (point === "for" ? 1 : point === "against" ? -1 : 0), 0);
  const quiet = useRef(muted);
  quiet.current = muted;
  useEffect(() => {
    let gone = false;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    (async () => {
      await wait(900);
      for (const side of ["for", "against"] as const) {
        if (gone) return;
        setTurn(side);
        await (side === "for" ? yes : no).current?.say(round.lines[side === "for" ? 0 : 1]);
        await wait(250);
      }
      if (!gone) setTurn(null);
    })();
    return () => {
      gone = true;
      yes.current?.stop();
      no.current?.stop();
    };
  }, [round.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (point: Point) => {
    if (picked) return;
    yes.current?.stop();
    no.current?.stop();
    setPicked(point);
    onPoint(point);
  };
  const half = (side: "for" | "against", who: AdvisorId, stand: string) => (
    <section className={`dk-half dk-${side} ${turn && turn !== side ? "dim" : ""} ${picked === side ? "won" : ""}`} style={{ flexGrow: 1 + (side === "for" ? lead : -lead) * 0.12 }}>
      <div className="dk-person"><Stage ref={side === "for" ? yes : no} who={who} scene={NO_ROOM} muted={muted} /></div>
      <div className="dk-case">
        <p className="dk-stand">{advisor(who).name} says {stand}</p>
        <b>{round[side].big}</b>
        <p>{round[side].text}</p>
        <q>{lineText(who, round.lines[side === "for" ? 0 : 1])}</q>
      </div>
    </section>
  );
  return (
    <div className="dk-debate">
      <h1><span>{at + 1} of {count}</span>{round.name}</h1>
      <div className="dk-halves">{half("for", "mateo", seller ? "sell" : "yes")}{half("against", "aiko", seller ? "wait" : "not so fast")}</div>
      <div className="dk-judge" role="group" aria-label="Who made the better point?">
        <span>Who made the better point?</span>
        <div>{([["for", "Mateo"], ["even", "Too close"], ["against", "Aiko"]] as const).map(([point, name]) => <button key={point} aria-pressed={(picked ?? answers.rounds[round.id]) === point} disabled={!!picked} onClick={() => choose(point)}>{name}</button>)}</div>
      </div>
    </div>
  );
}

/** The part of the picture in color is the part of the home that is theirs. */
function Years({ home, rate, onNext }: { home: HomeState; rate: number; onNext: () => void }) {
  const seller = home.property.mode === "seller";
  const most = seller ? 10 : 30;
  const [years, setYears] = useState(0);
  const [growth, setGrowth] = useState(3);
  const touched = useRef(false);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setYears(seller ? 2 : 10);
    // Turns by itself once, so it is clear what the dial does.
    const goal = seller ? 2 : 10;
    const began = performance.now() + 900;
    let frame = requestAnimationFrame(function tick(now) {
      if (touched.current) return;
      const t = Math.max(0, Math.min(1, (now - began) / 2200));
      setYears(Math.round(goal * (1 - (1 - t) ** 2)));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [seller]);
  const now = seller ? waiting(home.property, years, growth / 100) : ownership(home.property, rate, years, growth / 100);
  const share = Math.max(0, Math.min(1, now.share));
  const today = seller ? waiting(home.property, 0) : null;
  const calendar = new Date().getFullYear() + years;
  return (
    <div className="dk-years">
      <div className="dk-house" aria-hidden="true">
        <img className="grey" src="/house/front.webp" alt="" />
        <img className="mine" src="/house/front.webp" alt="" style={{ clipPath: `inset(${(1 - share) * 100}% 0 0 0)` }} />
        <i className={share > 0.8 ? "under" : ""} style={{ top: `${(1 - share) * 100}%` }}><span>{Math.round(share * 100)}% yours</span></i>
      </div>
      <section className="dk-dial">
        <h1>{years === 0 ? "Today" : calendar}</h1>
        <p>{seller
          ? years === 0 ? `Sell now and you’d keep about ${money(now.yours)}.` : `Wait ${years} year${years > 1 ? "s" : ""} and you’d keep about ${money(now.yours)}. That’s ${money(Math.abs(now.yours - today!.yours))} ${now.yours >= today!.yours ? "more" : "less"} than today.`
          : years === 0 ? `You put 20% down. The bank holds the other ${money(now.owed)}.` : `After ${years} year${years > 1 ? "s" : ""}, about ${short(Math.max(0, now.yours))} of this home is yours. You still owe ${short(now.owed)}.`}</p>
        <label className="dk-turn"><span>{seller ? "Years you wait" : "Years you stay"}</span><input type="range" min={0} max={most} value={years} aria-valuetext={`${years} years, ${Math.round(share * 100)}% yours`} onChange={(event) => { touched.current = true; setYears(Number(event.target.value)); }} /></label>
        <div className="dk-growth" role="group" aria-label="Home prices each year"><span>If prices each year</span>{[-2, 0, 3, 5].map((value) => <button key={value} aria-pressed={growth === value} onClick={() => { touched.current = true; setGrowth(value); }}>{value === 0 ? "stay flat" : value < 0 ? `fall ${-value}%` : `rise ${value}%`}</button>)}</div>
        <p className="dk-small">{seller ? "Leaves your payoff as it is today, with a 5% commission and 2% in costs. Before tax." : `Loan at ${rate.toFixed(2)}% for 30 years. Before the cost of selling.`} Nobody knows what prices will do, so try more than one.</p>
        <button className="btn hot big" onClick={onNext}>See my answer</button>
      </section>
    </div>
  );
}

const words: Record<Point, string> = { for: "Mateo", even: "Too close", against: "Aiko" };

function Answer({ home, answers, decision, rate, list, load, refresh, say, again, picture }: { home: HomeState; answers: Answers; decision: Decision; rate: number; list: Round[]; load: () => Promise<void>; refresh: () => Promise<void>; say: (text: string) => void; again: () => void; picture: (at: number) => { url: string } }) {
  const { property } = home;
  const mode = property.mode;
  const result = verdict(answers, mode);
  const ids = roundIds[mode];
  const jobs = jobsFor(answers);
  const partner = decision.others.find((other) => other.answers && !other.sample) ?? decision.others.find((other) => other.answers);
  const waitingFor = decision.others.filter((other) => !other.done);
  const differ = partner?.answers
    ? [
        ...rooms.filter((room) => partner.answers!.rooms[room.id] !== answers.rooms[room.id]).map((room) => ({ id: room.id as string, name: room.name, mine: feelings[mode][answers.rooms[room.id]!], theirs: feelings[mode][partner.answers!.rooms[room.id]!] })),
        ...ids.filter((id) => partner.answers!.rounds[id] !== answers.rounds[id]).map((id) => ({ id: `r-${id}`, name: roundNames[id], mine: words[answers.rounds[id]!], theirs: words[partner.answers!.rounds[id]!] })),
      ]
    : [];
  const total = rooms.length + ids.length;
  const [known] = useState(() => readGrade(mode, property.is_sample ? undefined : property.price));
  const act = async (change: () => Promise<unknown>, done: string) => {
    try {
      await change();
      await Promise.all([load(), refresh()]);
      say(done);
    } catch (problem) {
      say((problem as Error).message);
    }
  };
  const summary = [
    `${result.title} ${result.next}`,
    ...ids.map((id) => `${roundNames[id]}: ${words[answers.rounds[id]!]}${answers.rounds[id] === "even" ? "" : ` (${list.find((round) => round.id === id)?.[answers.rounds[id] as "for" | "against"].big ?? ""})`}`),
    `Rooms: ${rooms.map((room) => `${room.name.toLowerCase()}, ${feelings[mode][answers.rooms[room.id]!].toLowerCase()}`).join("; ")}.`,
  ].join("\n");
  return (
    <div className="dk-answer">
      <section className="dk-title">
        <h1>{result.title}</h1>
        <p>{result.next}</p>
        <p className="dk-small">This only adds up your own choices. It isn’t advice from an agent, a lender or an appraiser.</p>
        <div className="row">
          <button className="btn light" onClick={() => {
            const form = new FormData();
            form.set("title", "My answer after the walk");
            form.set("body", summary);
            act(() => call("/api/notes", "POST", form), "Saved to your private notes");
          }}><Icon name="plus" />Save as a note</button>
          {jobs.length > 0 && <button className="btn light" onClick={() => act(() => call("/api/home", "PATCH", { works: [...home.works.filter((work) => !jobs.some((item) => item.id === work.id)), ...jobs.map((item) => ({ id: item.id, cost: item.cost }))] }), "Added to the renovation plan")}>Plan the {jobs.length} change{jobs.length > 1 ? "s" : ""}</button>}
          <button className="btn clear" onClick={again}>Walk again</button>
        </div>
      </section>

      {(known || !property.is_sample) && (
        <section className="dk-card dk-known">
          <h2>How well you know this deal</h2>
          {known ? (
            <><div className="dk-grade"><GradeRing grade={known.grade} /><p><b>{known.grade.title}</b> {known.weak ? `Your weakest point is “${topicNames[known.weak].toLowerCase()}”. Settle that before you act on your answer.` : "You can trust your own judgment on the numbers."}</p></div>
            {(known.weak || !known.grade.done) && <Link className="btn" href="/?grade=1" onClick={() => carry(property)}>{known.grade.done ? "Raise my grade" : "Finish my grade"}</Link>}</>
          ) : (
            <><p>You’ve made up your mind about the house. Now check how well you know the numbers behind it.</p><Link className="btn" href="/?grade=1" onClick={() => carry(property)}>Get my grade</Link></>
          )}
        </section>
      )}

      <section className="dk-card dk-mine">
        <h2>What you said</h2>
        <ul className="dk-rooms">{rooms.map((room, at) => <li key={room.id} className={answers.rooms[room.id]}><img src={picture(at).url} alt="" /><b>{room.name}</b><span>{feelings[mode][answers.rooms[room.id]!]}</span></li>)}</ul>
        <ul className="dk-points">{ids.map((id) => <li key={id} className={answers.rounds[id]}><span>{roundNames[id]}</span><i /><b>{words[answers.rounds[id]!]}</b></li>)}</ul>
      </section>

      <section className="dk-card">
        <h2>{partner ? `You and ${partner.name === "Your partner" ? "your partner" : partner.name}` : "Deciding with someone?"}</h2>
        {partner && (
          <>
            <p className="dk-agree"><b>{total - differ.length} of {total}</b> answers match.{partner.sample && <span className="sample">Sample partner</span>}</p>
            {differ.length ? <><p>Talk about these first:</p><table><thead><tr><th /><th>You</th><th>{partner.name}</th></tr></thead><tbody>{differ.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.mine}</td><td>{item.theirs}</td></tr>)}</tbody></table></> : <p>You see it the same way. That’s rare, so enjoy it.</p>}
          </>
        )}
        {waitingFor.map((other) => <p key={other.name}>{other.name} hasn’t finished yet.</p>)}
        <p>{partner?.sample !== false && "Send your partner the link. "}Neither of you sees the other’s answers until you’ve both finished, so nobody is talked into anything.</p>
        <button className="btn" onClick={() => {
          const url = `${location.origin}/join/${home.inviteToken}?walk=1`;
          navigator.clipboard.writeText(url).then(() => say("Link copied. It opens the walk for them."), () => window.prompt("Copy this link", url));
        }}><Icon name="link" />Copy the link for your partner</button>
      </section>

      <section className="dk-card">
        <h2>What would change your mind?</h2>
        <p>Draw a line. We check it every day this demo home is open, and tell you and your team when it’s met.</p>
        <Line kind="rate" name="Tell me when the 30-year rate is" now={rate} watch={decision.watches.find((item) => item.kind === "rate")} min={3} max={Math.floor((rate - 0.05) * 20) / 20} start={Math.floor((rate - 0.5) * 20) / 20} step={0.05} show={(value) => `${value.toFixed(2)}%`} set={(below) => act(() => call("/api/decision", "PUT", { watch: { kind: "rate", below } }), below === null ? "Line removed" : "Line set. We’ll check it every day")} />
        {mode === "buyer" && <Line kind="price" name="Tell me when the price is" now={property.price} watch={decision.watches.find((item) => item.kind === "price")} min={Math.round((property.price * 0.7) / 1000) * 1000} max={Math.max(1000, Math.floor((property.price - 1000) / 1000) * 1000)} start={Math.round((property.price * 0.97) / 1000) * 1000} step={1000} show={money} set={(below) => act(() => call("/api/decision", "PUT", { watch: { kind: "price", below } }), below === null ? "Line removed" : "Line set. We’ll tell you when the price in the home’s details reaches it")} />}
      </section>
      <p className="dk-end"><Link className="btn hot big" href="/home">Next: put your answer to work</Link></p>
    </div>
  );
}

function Line({ kind, name, now, watch, min, max, start, step, show, set }: { kind: string; name: string; now: number; watch?: { below: number; met: boolean }; min: number; max: number; start: number; step: number; show: (value: number) => string; set: (below: number | null) => void }) {
  const [value, setValue] = useState(watch?.below ?? start);
  return (
    <div className="dk-line" data-kind={kind}>
      <label className="range"><span>{name}</span><b>{show(value)} or lower</b><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => setValue(Number(event.target.value))} /></label>
      <p>{watch ? (watch.met ? "This line was met. Time to look again." : `Watching for ${show(watch.below)}.`) : `It’s ${show(now)} today.`}</p>
      <button className="btn" disabled={watch?.below === value && !watch.met} onClick={() => set(value)}>{watch ? "Move the line" : "Draw the line"}</button>
      {watch && <button className="link" onClick={() => set(null)}>Remove</button>}
    </div>
  );
}
