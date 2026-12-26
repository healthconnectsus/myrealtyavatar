"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { lineText, type LineKey } from "@/lib/advisors";
import { exampleRent } from "@/lib/decide";
import { aboutVisit, complete, facts, lineFor, modeOf, placeName, readVisit, replyTo, sideNames, sides, startingNumbers, worries, worryOf, type Side, type Step, type Visit } from "@/lib/greet";
import { gradeOf, keepMarks, readGrade, readMarks, topicsFor, type Grade, type Marks, type TopicId } from "@/lib/grasp";
import { areas, type Market } from "@/lib/market";
import { money, short } from "@/lib/money";
import type { AdvisorId } from "@/lib/types";
import { Check, Report } from "./check";
import { Icon } from "./icon";
import { Loading } from "./market-parts";
import { Talk } from "./talk";
import type { MarketView } from "./use-market";

export type Going = "walk" | { ask: string };
export type GreeterHandle = { choose: (side: Side) => void; walk: () => void };

/** The first conversation: how can I help, where, how much, what matters. Each answer is one tap, and nothing is sent anywhere. */
export function Greeter({ who, name, view, say, onVisit, onGo, onQuestion, onAnswer, onThinking, muted, tally, busy, problem, sayLine, onGrade, ref }: {
  sayLine: (key: LineKey) => void;
  onGrade: (grade: Grade | null) => void;
  ref?: Ref<GreeterHandle>;
  who: AdvisorId;
  name: string;
  view: MarketView;
  say: (step: Step, side?: Side) => void;
  onVisit: (visit: Visit, step: Step) => void;
  onGo: (visit: Visit, to: Going) => void;
  onQuestion: (text: string) => Promise<boolean>;
  onAnswer: (text: string, sound?: string) => void;
  onThinking: (on: boolean) => void;
  muted: boolean;
  tally: ReactNode;
  busy: boolean;
  problem: string;
}) {
  const [visit, setVisit] = useState<Visit>({});
  const [step, setStep] = useState<Step>("hello");
  const [kept, setKept] = useState<Visit | null>(null);
  const [question, setQuestion] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const market: Market | null = view.market?.area.id === view.area ? view.market : null;

  const [marks, setMarks] = useState<Marks>({});
  const [raise, setRaise] = useState<TopicId | undefined>();
  const topics = market && visit.price ? topicsFor(visit, market) : [];
  const ids = topics.map((topic) => topic.id);

  useEffect(() => {
    const before = readVisit();
    if (!before) return;
    // Back from the walk or the demo home to finish the grade: straight to it, with nothing to answer again.
    if (new URLSearchParams(location.search).has("grade") && before.price) {
      history.replaceState(null, "", "/");
      const known = readMarks(before);
      view.setArea(before.area!);
      setVisit(before);
      setMarks(known);
      const grade = Object.keys(known).length ? (readGrade(modeOf(before.side))?.grade ?? null) : null;
      onGrade(grade);
      const next: Step = grade?.done ? "report" : "check";
      setStep(next);
      onVisit(before, next);
      return;
    }
    setKept(before);
    setStep("back");
  }, []);

  const go = (next: Step, change: Visit = {}) => {
    const now = { ...visit, ...change };
    setVisit(now);
    setStep(next);
    onVisit(now, next);
    if (next !== "check") say(next, now.side);
    setRaise(undefined);
    if (next === "answer" && complete(now)) localStorage.setItem("visit", JSON.stringify(now));
    if (next === "answer") {
      const known = readMarks(now);
      setMarks(known);
      onGrade(Object.keys(known).length ? (readGrade(modeOf(now.side))?.grade ?? null) : null);
    }
    // The next question replaces this one, so keyboards and screen readers move with it.
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  /** Typed questions are answered here, aloud. Where that service is not available, the demo home answers them. */
  const talk = async () => {
    const text = question.trim();
    if (!text || !(await onQuestion(text))) return;
    setStep("talk");
    onVisit(visit, "talk");
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const askBox = (hint: string) => (
    <form className="greet-ask" onSubmit={(event) => { event.preventDefault(); talk(); }}>
      <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={400} aria-label="Your question" placeholder={hint} />
      <button className="round" aria-label="Ask" disabled={!question.trim()}><Icon name="send" /></button>
    </form>
  );
  const choose = (side: Side) => {
    // Another side asks other questions, so the old worry no longer fits.
    const worry = modeOf(side) === modeOf(visit.side) ? visit.worry : undefined;
    go("where", { side, worry });
  };
  const place = (id: string) => {
    view.setArea(id);
    const moved = id !== visit.area;
    go(visit.side === "think" ? "answer" : "price", { area: id, ...(moved && { price: undefined, owe: undefined, sqft: undefined, rent: undefined }) });
  };
  const quiz = (id?: TopicId) => {
    const done = ids.every((item) => marks[item]);
    go(done && !id ? "report" : "check");
    setRaise(id);
    if (!id && !done) sayLine("k_start");
  };
  const mark = (id: TopicId, score: number, hard: boolean) => {
    const now = { ...marks, [id]: { score: Math.max(score, marks[id]?.score ?? 0), hard: hard || !!marks[id]?.hard } };
    setMarks(now);
    keepMarks(visit, ids, now);
    onGrade(gradeOf(now, ids));
  };
  useImperativeHandle(ref, () => ({ choose, walk: () => onGo(visit, "walk") }));
  const restart = () => {
    setMarks({});
    onGrade(null);
    localStorage.removeItem("grasp");
    localStorage.removeItem("visit");
    setKept(null);
    setVisit({});
    setStep("hello");
    onVisit({}, "hello");
    say("hello");
  };

  const mode = modeOf(visit.side);
  const [area, setArea] = useState(view.area);
  const reply = step === "answer" && market ? replyTo(visit, market) : null;
  const worry = worryOf(visit);
  const heading = step === "hello" ? "How may I help you?" : step === "talk" ? "Ask me anything" : reply ? reply.title : step === "report" ? (gradeOf(marks, ids)?.title ?? "") : lineText(who, lineFor(step, visit.side));

  const trail: [Step, string][] = [];
  if (step !== "hello" && step !== "back") {
    if (visit.side) trail.push(["hello", sideNames[visit.side]]);
    if (visit.area && step !== "where") trail.push(["where", visit.area === "US" ? "Anywhere" : placeName(visit.area)]);
    if (visit.price && step !== "price" && step !== "where") trail.push(["price", short(visit.price)]);
    if (worry && step === "answer") trail.push(["worry", worry[1]]);
  }

  return (
    <div className={`greet at-${step}`}>
      {step === "hello" && <p className="greet-who">Hi, I’m {name}, your AI real estate advisor.</p>}
      {trail.length > 0 && <div className="trail" role="group" aria-label="Your answers. Tap one to change it.">{trail.map(([to, text]) => <button key={to} onClick={() => go(to)}>{text}<Icon name="pencil" /></button>)}</div>}
      {step !== "check" && <h1 ref={title} tabIndex={-1}>{heading}</h1>}

      {step === "hello" && (
        <>
          <div className="picks">{sides.map(([id, text]) => <button key={id} onClick={() => choose(id)}>{text}</button>)}</div>
          {askBox("Or ask me a question")}
          <p className="greet-small">No account, no phone number. You decide, I bring the numbers.</p>
        </>
      )}

      {step === "talk" && (
        <>
          <Talk first={question} about={aboutVisit(visit)} muted={muted} onAnswer={onAnswer} onThinking={onThinking} />
          {complete(visit) ? <div className="picks small"><button onClick={() => go("answer")}>Back to my numbers</button></div> : <div className="picks small">{sides.slice(0, 2).map(([id, text]) => <button key={id} onClick={() => choose(id)}>{text}</button>)}</div>}
        </>
      )}

      {step === "back" && kept && (
        <div className="picks">
          <button onClick={() => { view.setArea(kept.area!); go("answer", kept); }}>{kept.side === "think" ? `Yes, show me ${placeName(kept.area!)}` : `Yes, ${sideNames[kept.side!].toLowerCase()} ${kept.area === "US" ? "" : `in ${placeName(kept.area!)}`}`}</button>
          <button onClick={restart}>No, start fresh</button>
        </div>
      )}

      {step === "where" && (
        <form className="greet-where" onSubmit={(event) => { event.preventDefault(); place(area); }}>
          <label>Metro area<select value={area} onChange={(event) => setArea(event.target.value)}>{areas.map((item) => <option key={item.id} value={item.id}>{item.id === "US" ? "Somewhere else in the U.S." : item.name}</option>)}</select></label>
          <button className="btn hot big">Next</button>
        </form>
      )}

      {step === "price" && (market ? <Numbers key={market.area.id} visit={visit} market={market} seller={mode === "seller"} onDone={(numbers) => go(visit.worry ? "answer" : "worry", numbers)} /> : <Loading failed={view.failed} />)}

      {step === "worry" && <div className="picks">{worries[mode].map(([id, text]) => <button key={id} onClick={() => go("answer", { worry: id })}>{text}</button>)}</div>}

      {step === "check" && (topics.length ? <Check key={raise ?? "all"} topics={topics} marks={marks} start={raise} say={sayLine} onMark={mark} onDone={() => go("report")} /> : <Loading failed={view.failed} />)}
      {step === "report" && (topics.length ? <Report topics={topics} marks={marks} name={name} busy={busy} onWalk={() => onGo(visit, "walk")} onRaise={quiz} onAsk={(text) => onGo(visit, { ask: text })} /> : <Loading failed={view.failed} />)}
      {step === "report" && problem && <p className="error" role="alert">{problem}</p>}

      {step === "answer" && (reply && market ? (
        <div className="reply">
          <div className="reply-text">
            <p>{reply.text}</p>
            {reply.more && <p>{reply.more}</p>}
            {visit.worry === "rent" && visit.side === "buy" && <Range name="Your rent a month" shown={money(visit.rent ?? exampleRent(visit.price!))} value={visit.rent ?? exampleRent(visit.price!)} set={(rent) => { const now = { ...visit, rent }; setVisit(now); onVisit(now, step); localStorage.setItem("visit", JSON.stringify(now)); }} min={500} max={12_000} step={50} />}
            {visit.worry === "fix" && visit.side !== "think" && tally}
            <dl>{facts(market).map(([figure, text]) => <div key={text}><dt>{text}</dt><dd>{figure}</dd></div>)}</dl>
            <p className="greet-small">An estimate from public figures and your rough numbers. It isn’t advice from an agent, a lender or an appraiser. <a className="link" href="#market">See the sources</a></p>
          </div>
          <div className="reply-next">
            {visit.side === "think" ? (
              <>
                <button className="btn hot big" disabled={busy} onClick={() => onGo(visit, "walk")}>{busy ? "Opening the door…" : `Walk in with ${name}`}</button>
                <p>Practice on a sample home: five rooms, two advisors who disagree, and you’re the judge.</p>
              </>
            ) : (
              <>
                <button className="btn hot big" disabled={busy} onClick={() => quiz()}>{ids.length && ids.every((id) => marks[id]) ? "Next: see my grade" : "Next: how well do you know this deal?"}</button>
                <p>Guess {ids.length} key figures, see the real ones, and get your grade. It takes about two minutes.</p>
              </>
            )}
            {visit.side === "think" ? (
              <div className="picks small"><button onClick={() => go("price", { side: "buy" })}>Help me buy</button><button onClick={() => go("price", { side: "sell" })}>Help me sell</button></div>
            ) : (
              <button className="link" disabled={busy} onClick={() => onGo(visit, "walk")}>{busy ? "Opening the door…" : "Skip ahead and walk in"}</button>
            )}
            {problem && <p className="error" role="alert">{problem}</p>}
            {askBox("Or ask me about this")}
          </div>
        </div>
      ) : <Loading failed={view.failed} />)}
    </div>
  );
}

function Range({ name, shown, value, set, min, max, step }: { name: string; shown: string; value: number; set: (value: number) => void; min: number; max: number; step: number }) {
  return <label className="greet-range"><span>{name}</span><b>{shown}</b><input type="range" min={min} max={max} step={step} value={Math.min(value, max)} aria-valuetext={shown} onChange={(event) => set(Number(event.target.value))} /></label>;
}

function Numbers({ visit, market, seller, onDone }: { visit: Visit; market: Market; seller: boolean; onDone: (numbers: Visit) => void }) {
  const start = startingNumbers(market);
  const [price, setPrice] = useState(visit.price ?? start.price);
  const [owe, setOwe] = useState(visit.owe ?? start.owe);
  const [sqft, setSqft] = useState(visit.sqft ?? start.sqft);
  return (
    <form className="greet-numbers" onSubmit={(event) => { event.preventDefault(); onDone({ price, sqft, owe: seller ? Math.min(owe, price) : undefined }); }}>
      <div>
        <Range name={seller ? "It’s worth about" : "Price"} shown={money(price)} value={price} set={setPrice} min={100_000} max={3_000_000} step={10_000} />
        {seller && <Range name="I still owe" shown={money(Math.min(owe, price))} value={Math.min(owe, price)} set={setOwe} min={0} max={price} step={10_000} />}
        <Range name="Size" shown={`${sqft.toLocaleString("en-US")} sq ft`} value={sqft} set={setSqft} min={400} max={6_000} step={50} />
      </div>
      <button className="btn hot big">Next</button>
      <p className="greet-small">These start at a middle-priced home in {placeName(market.area.id)}{seller ? ", with 40% still owed" : ""}. Move them to match yours.</p>
    </form>
  );
}
