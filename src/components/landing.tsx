"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { advisor, advisors, type LineKey } from "@/lib/advisors";
import { areas, dayName, last, type Market } from "@/lib/market";
import { job, money, short } from "@/lib/money";
import type { Grade } from "@/lib/grasp";
import { homeFrom, isOurs, lineFor, modeOf, placeName, sideNames, type Step, type Visit } from "@/lib/greet";
import type { Room } from "@/lib/film";
import { official } from "@/lib/avatar";
import type { AdvisorId, HomeState, Work } from "@/lib/types";
import { Clip } from "./clip";
import { GradeRing } from "./check";
import { Greeter, type Going, type GreeterHandle } from "./greeter";
import { HouseFilm, type HouseFilmHandle } from "./house-film";
import { Icon } from "./icon";
import { Leaning, Loading, Sources, Trends } from "./market-parts";
import { SiteFooter } from "./site-footer";
import { NO_ROOM, Stage, type StageHandle } from "./stage";
import { call } from "./use-home";
import { useMarket } from "./use-market";
import { totals, ValueLab } from "./value-lab";

/** Parts of the house that can be tapped, and where they are in the photo. */
const pins = [["siding", "Siding", "0.75,0.33"], ["door", "Front door", "0.47,0.62"], ["stone", "Stone front", "0.6,0.46"], ["garage", "Garage door", "0.79,0.6"]] as const;

/** Every question has its own room, so answering is walking through the house. */
const roomFor: Record<Step, Room> = { hello: "front", back: "front", where: "living", price: "kitchen", worry: "bedroom", answer: "patio", talk: "living", check: "kitchen", report: "patio" };

const questions = ["What did similar homes sell for?", "What are interest rates doing?", "Should we rent or buy?", "Is it priced right?", "Should we buy this home?"];

export function Landing({ first }: { first: Market }) {
  const [who, setWho] = useState<AdvisorId>("nina");
  const [line, setLine] = useState<string | null>(null);
  const [works, setWorks] = useState<Work[]>([{ id: "stone", cost: 11702 }]);
  const stage = useRef<StageHandle>(null);
  const [side, setSide] = useState<"buyer" | "seller">("buyer");
  const view = useMarket("Denver, CO", first);
  const { market, failed, area, setArea } = view;
  const shown = market?.area.id === area ? market : null;
  const rate = last(first.national.rate30);
  const now = advisor(who);
  const sum = totals(works);
  const start = `/home?with=${who}`;
  const walk = `/decide?with=${who}`;
  const [entering, setEntering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [step, setStep] = useState<Step>("hello");
  const [visit, setVisit] = useState<Visit>({});
  const [grade, setGrade] = useState<Grade | null>(null);
  const [away, setAway] = useState(false);
  const greeter = useRef<GreeterHandle>(null);
  const slab = useRef<HTMLElement>(null);
  const film = useRef<HouseFilmHandle>(null);
  const spoken = useRef<LineKey | null>(null);
  const router = useRouter();
  // Once the conversation is out of sight, a bar with its next step keeps it within reach.
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    watch.observe(slab.current!);
    return () => watch.disconnect();
  }, []);
  const sayLine = (key: LineKey) => {
    spoken.current = key;
    stage.current?.say(key);
  };
  const back = () => window.scrollTo({ top: 0, behavior: still() ? "instant" : "smooth" });
  useEffect(() => router.prefetch("/decide"), [router]);

  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** The camera goes in through the front door, and the walk starts on the other side. */
  const throughTheDoor = async () => {
    stage.current?.stop();
    if (still()) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
    setEntering(true);
    film.current?.leave();
    await new Promise((resolve) => setTimeout(resolve, 1000));
  };
  /** Puts the visitor's numbers into their demo home, then opens it. A home they filled in themselves is left alone. */
  const goIn = async (told: Visit, to: Going) => {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const mine = homeFrom(told);
      if (mine) {
        await call("/api/home", "POST");
        const home = (await call("/api/home", "GET")) as HomeState;
        if (home.members.find((person) => person.me)?.is_owner && isOurs(home.property)) await call("/api/home", "PATCH", mine);
      }
      if (to !== "walk") {
        sessionStorage.setItem("ask", to.ask);
        return router.push(start);
      }
      await throughTheDoor();
      router.push(walk);
    } catch (reason) {
      setProblem((reason as Error).message);
      setBusy(false);
      setEntering(false);
    }
  };
  const enter = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || still()) return;
    event.preventDefault();
    throughTheDoor().then(() => router.push(walk));
  };
  const fixing = step === "answer" && visit.worry === "fix" && visit.side !== "think";
  const room = fixing ? "front" : roomFor[step];
  return (
    <>
      <div className={`film at-${room} ${entering ? "entering" : ""} ${fixing ? "fixing" : ""}`}>
        <HouseFilm ref={film} room={room} fixing={fixing}>
          <div className="film-who">
            <Stage ref={stage} who={who} scene={NO_ROOM} whole muted={muted} onLine={setLine} />
          </div>
          {fixing && pins.map(([id, name, spot]) => {
            const on = works.some((work) => work.id === id);
            return (
              <button key={id} className="pin" data-spot={spot} aria-pressed={on} onClick={() => setWorks(on ? works.filter((work) => work.id !== id) : [...works, { id, cost: job(id).cost }])}>
                <Icon name={on ? "check" : "plus"} /><span>{name}</span><b>+{short(job(id).adds)}</b>
              </button>
            );
          })}
          <div className="hear">
            <button onClick={() => (line ? stage.current?.stop() : sayLine(step === "check" || step === "report" ? (spoken.current ?? lineFor(step)) : lineFor(step === "talk" ? "hello" : step, visit.side)))}><Icon name={line ? "stop" : "play"} />{line ? "Stop" : `Hear ${now.name}`}</button>
            <button aria-pressed={muted} aria-label={muted ? "Turn the voice on" : "Turn the voice off"} onClick={() => { if (!muted) stage.current?.stop(); setMuted(!muted); }}><Icon name={muted ? "mute" : "sound"} /></button>
          </div>
        </HouseFilm>
        <header className="top">
          <Link href="/"><img src="/brand/logo-light.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link>
          <nav aria-label="Main"><a href="#market">Market data</a><a href="#value">Renovation value</a><a href="#viewing">After the walk</a><a href="#advisors">Advisors</a></nav>
          <Link className="top-app" href="/download"><span className="long">Get the </span>app</Link>
          <Link className="top-signin" href="/signin">Sign in</Link>
          <Link className="btn light" href={start}><span className="long">Open the </span>demo</Link>
        </header>
      <main className="slab" ref={slab}>
        <Greeter
          who={who}
          name={now.name}
          view={view}
          ref={greeter}
          say={(next, told) => sayLine(lineFor(next, told))}
          sayLine={sayLine}
          onGrade={setGrade}
          onVisit={(told, next) => {
            setVisit(told);
            setStep(next);
            setProblem("");
            if (told.side) setSide(modeOf(told.side));
          }}
          onGo={goIn}
          onQuestion={async (text) => {
            if (await official()) return true;
            sessionStorage.setItem("ask", text);
            router.push(start);
            return false;
          }}
          onAnswer={(text, sound) => stage.current?.answer(text, sound)}
          onThinking={(on) => { if (on) stage.current?.stop(); stage.current?.mood(on ? "thinking" : null); }}
          muted={muted}
          tally={<p className="tally" aria-live="polite">{works.length ? <>Spend <b>{money(sum.cost)}</b>, add <b>{money(sum.adds)}</b></> : "Nothing picked yet"}</p>}
          busy={busy}
          problem={problem}
        />
      </main>
      </div>

      <section className="market wrap" id="market">
        <h2>{visit.area && visit.area !== "US" ? `Where ${placeName(visit.area)} stands today` : "It starts with where the market stands"}</h2>
        <div className="market-bar">
          <label className="area-pick">Area <select value={area} onChange={(event) => setArea(event.target.value)}>{areas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="switch" role="group" aria-label="Your side">{(["buyer", "seller"] as const).map((mode) => <button key={mode} aria-pressed={side === mode} onClick={() => setSide(mode)}>{mode === "buyer" ? "Buying" : "Selling"}</button>)}</div>
          {rate && <p>30-year mortgage rate <b>{rate[1].toFixed(2)}%</b> <span className="hint">{dayName(rate[0])}</span></p>}
        </div>
        {shown ? <div className="market-grid"><Leaning market={shown} mode={side} /><Trends market={shown} /></div> : <Loading failed={failed} />}
        <div className="market-ask">
          <b>Ask {now.name}</b>
          <div className="chips">{questions.map((text) => <Link key={text} href={`/home?with=${who}&ask=${encodeURIComponent(text)}`}>{text}</Link>)}</div>
        </div>
        {shown && <Sources market={shown} />}
      </section>

      <section className="value" id="value">
        <div className="wrap">
          <h2>{side === "seller" ? "Then decide what to fix" : "Then look at what you’d change"}</h2>
          <p className="lead">{visit.price ? "Pick the work, change the cost, and see what it does to the home you told us about." : "Try it on the sample home. Pick the work, change the cost, and see what a sale would give back."}</p>
          <ValueLab works={works} price={visit.price ?? 1250000} onChange={setWorks} />
        </div>
      </section>

      <section className="clash">
        <div className="clash-yes"><img src="/avatar/mateo.webp" alt="" loading="lazy" /></div>
        <div className="clash-no"><img src="/avatar/aiko.webp" alt="" loading="lazy" /></div>
        <div className="clash-in">
          <h2>Mateo says yes. Aiko says not so fast.</h2>
          <p>You know the numbers and the house. Now hear both sides argue with them, and call each point yourself. Then compare with your partner, who answered without seeing yours.</p>
          <Link className="btn light big" href={walk} onClick={enter}>Be the judge</Link>
        </div>
      </section>

      <section className="viewing wrap" id="viewing">
        <h2>And everyone who decides with you stays in it</h2>
        <ol>
          <li>
            <time>Sat 10:14</time>
            <div><h3>You notice something, so you say it</h3><p>Tap once and talk. The note stays private until you share it.</p></div>
            <div className="show note-show"><b>Kitchen: keep the cabinets</b><Clip src="/voices/elena-note.mp3" seconds={7} seed="kitchen" label="a sample voice note" /><p>“The counters are tired, though. Let’s get a quote before the second showing.”</p></div>
          </li>
          <li>
            <time>Sat 10:21</time>
            <div><h3>Photos go into the house file</h3><p>Snap them as you walk and pick the room. Location data is removed on the way in.</p></div>
            <div className="show photo-show">{[["living", "Living room"], ["kitchen", "Kitchen"], ["patio", "Patio"]].map(([file, name]) => <figure key={file}><img src={`/house/${file}.webp`} alt="" loading="lazy" /><figcaption>{name}</figcaption></figure>)}</div>
          </li>
          <li>
            <time>Sat 10:22</time>
            <div><h3>Your team hears about it right away</h3><p>Your partner, your agent and your lender join with a link. Everyone sees the same home.</p></div>
            <div className="show team-show">
              <p><img src="/avatar/elena.jpg" alt="" /><span><b>Emma</b> added 5 photos</span></p>
              <p><img src="/avatar/lukas.jpg" alt="" /><span><b>Daniel</b> The furnace is from 2009. Ask for the service record.</span></p>
            </div>
          </li>
          <li>
            <time>Sat 11:05</time>
            <div><h3>You find out what the work is worth</h3><p>See what comes back at resale before anyone picks a countertop.</p></div>
            <div className="show bars-show">
              {["kitchen", "bigkitchen"].map((id) => <div key={id}><b>{job(id).name}</b><span><i style={{ width: `${(job(id).adds / 82793) * 100}%` }} className="adds" /><i style={{ width: `${(job(id).cost / 82793) * 100}%` }} className="cost" /></span><em>{short(job(id).cost)} in, {short(job(id).adds)} back</em></div>)}
            </div>
          </li>
          <li>
            <time>Monday</time>
            <div><h3>The seller sees a plan</h3><p>Photos, improvements, price and take-home in five slides. Your advisor can present them out loud.</p></div>
            <div className="show deck-show"><img src="/house/front.webp" alt="" loading="lazy" /><div><small>2841 Willow Creek Lane</small><b>Your home, ready for the market</b></div></div>
          </li>
        </ol>
      </section>

      <section className="advisors" id="advisors">
        <div className="wrap">
          <h2>Who would you like beside you on the way?</h2>
          <div className="colonnade" role="group" aria-label="Choose your advisor">
            {advisors.map((item) => (
              <button
                key={item.id}
                aria-pressed={who === item.id}
                onClick={() => { stage.current?.stop(); setWho(item.id); }}
              >
                <span className="arch"><img src={`/avatar/${item.id}.webp`} alt="" loading="lazy" /></span>
                <b>{item.name}</b><span>{item.focus}</span>
              </button>
            ))}
          </div>
          <button className="btn hot big" onClick={back}>{step === "hello" ? `Start with ${now.name}` : `Continue with ${now.name}`}</button>
        </div>
      </section>

      <section className="about wrap">
        <h2>Good to know</h2>
        <div>
          <details><summary>Is the advisor a real person?</summary><p>No. The advisors are AI avatars with computer-made faces and voices. In this demo they give prepared answers, so they can’t replace your agent, your inspector or your lender.</p></details>
          <details><summary>Who can hear my voice notes?</summary><p>Only you, until you press “Share with team”. Then the people who joined with your invitation link can hear them.</p></details>
          <details><summary>What happens to what I add?</summary><p>Notes, photos and messages are stored for your demo home and deleted 14 days after you open it. You can delete everything sooner in the home’s details. Please don’t add anything confidential to a demo.</p></details>
          <details><summary>Is the market data real?</summary><p>Mortgage rates, asking prices, days on the market, homes for sale, home values and the rent trend are real and come from public sources, with their dates. They cover 32 metro areas and the whole country, not single streets. The sales near the sample home are made up and marked “Sample data”.</p></details>
          <details><summary>Where do the renovation numbers come from?</summary><p>They are national averages from the 2025 Cost vs. Value report, which compares what a job costs with what it adds at resale. Local numbers can be very different, so get quotes and ask an agent who knows the street.</p></details>
          <details><summary>Is 2841 Willow Creek Lane for sale?</summary><p>No. The address, the price, the teammates and the photos are all made up for the demo. You can replace them with a home of your own.</p></details>
        </div>
      </section>

      <SiteFooter />
      {away && (
        <aside className="next-bar" aria-label="Your next step">
          {grade ? <GradeRing grade={grade} small /> : <img src={`/avatar/${who}.jpg`} alt="" />}
          <p>
            <b>{step === "hello" ? "Are you buying or selling?" : step === "back" ? "Welcome back" : visit.side ? `${sideNames[visit.side]}${visit.area && visit.area !== "US" ? ` in ${placeName(visit.area)}` : ""}` : now.name}</b>
            <span>{step === "hello" ? `${now.name} takes it from there` : step === "back" ? "Your answers are still here" : step === "answer" && visit.side !== "think" ? "Next: see how well you know this deal" : step === "answer" || step === "report" ? "Next: walk through the house" : step === "check" ? `Next: question ${(grade?.known ?? 0) + 1}` : `${now.name} has one more question`}</span>
          </p>
          {step === "hello" ? (
            <><button className="btn hot" onClick={() => greeter.current?.choose("buy")}>Buying</button><button className="btn hot" onClick={() => greeter.current?.choose("sell")}>Selling</button></>
          ) : step === "report" ? (
            <button className="btn hot" disabled={busy} onClick={() => greeter.current?.walk()}>Walk in</button>
          ) : (
            <button className="btn hot" onClick={back}>Continue</button>
          )}
        </aside>
      )}
    </>
  );
}
