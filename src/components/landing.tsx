"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { advisor, advisors } from "@/lib/advisors";
import { job, short } from "@/lib/money";
import type { AdvisorId, Work } from "@/lib/types";
import { Clip } from "./clip";
import { Icon } from "./icon";
import { Stage, type StageHandle } from "./stage";
import { ValueLab } from "./value-lab";

export function Landing() {
  const [who, setWho] = useState<AdvisorId>("nina");
  const [line, setLine] = useState<string | null>(null);
  const [works, setWorks] = useState<Work[]>([{ id: "door", cost: 2435 }, { id: "kitchen", cost: 28458 }]);
  const stage = useRef<StageHandle>(null);
  const now = advisor(who);
  const start = `/home?with=${who}`;
  return (
    <>
      <div className="dusk">
        <header className="top">
          <Link href="/"><img src="/brand/logo-light.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link>
          <nav aria-label="Main"><a href="#viewing">How it works</a><a href="#value">Renovation value</a><a href="#advisors">Advisors</a></nav>
          <Link className="btn light" href={start}>Open the demo home</Link>
        </header>
        <main className="hero">
          <div className="hero-words">
            <h1>Bring an expert to every viewing.</h1>
            <p>{now.name} walks the home with you. Your notes and photos stay together, your team knows what changed, and every decision gets easier.</p>
            <div className="row"><Link className="btn hot big" href={start}>Open the demo home</Link></div>
            <p className="small">Free to try. No account, and nothing to install.</p>
          </div>
          <div className="gate">
            <div className="gate-arch left"><Stage ref={stage} who={who} scene="/house/living-soft.jpg" onLine={setLine} /></div>
            <div className="gate-arch right"><img src="/house/front.webp" alt="A modern farmhouse at dusk with its lights on" /></div>
            <svg viewBox="0 0 600 560" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
              <defs><linearGradient id="brand" x1="0" x2="1"><stop stopColor="#ea0a83" /><stop offset=".5" stopColor="#f4434a" /><stop offset="1" stopColor="#fb7d00" /></linearGradient></defs>
              <path d="M16 580V158a142 142 0 0 1 284 0v422M300 158a142 142 0 0 1 284 0v422" fill="none" stroke="url(#brand)" strokeWidth="32" strokeLinecap="round" />
            </svg>
            <button className="hear" onClick={() => (line ? stage.current?.stop() : stage.current?.say("hello"))}><Icon name={line ? "stop" : "play"} />{line ? "Stop" : `Meet ${now.name}`}</button>
            <p className="gate-line" aria-live="polite">{line}</p>
          </div>
        </main>
      </div>

      <section className="viewing wrap" id="viewing">
        <h2>One viewing, from the driveway to the decision</h2>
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

      <section className="value" id="value">
        <div className="wrap">
          <h2>Fix it, or leave it?</h2>
          <p className="lead">Try it on the sample home. Pick the work, change the cost, and see what a sale would give back.</p>
          <ValueLab works={works} price={1250000} onChange={setWorks} />
        </div>
      </section>

      <section className="sides wrap">
        <div className="buy">
          <h2>Buying</h2>
          <ul><li>Know what to check on the tour</li><li>Compare the price with homes nearby</li><li>See the monthly payment before you fall for it</li><li>Set your walk-away number</li></ul>
          <Link className="btn" href={start}>Tour the demo home</Link>
        </div>
        <div className="sell">
          <h2>Selling</h2>
          <ul><li>Fix only what pays back</li><li>Get every room ready for photos</li><li>See what you’d take home</li><li>Hand the seller a finished presentation</li></ul>
          <Link className="btn" href={start}>Prepare the demo home</Link>
        </div>
      </section>

      <section className="advisors" id="advisors">
        <div className="wrap">
          <h2>Who would you like beside you?</h2>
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
          <Link className="btn hot big" href={start}>Open the demo home with {now.name}</Link>
        </div>
      </section>

      <section className="about wrap">
        <h2>Good to know</h2>
        <div>
          <details><summary>Is the advisor a real person?</summary><p>No. The advisors are AI avatars with computer-made faces and voices. In this demo they give prepared answers, so they can’t replace your agent, your inspector or your lender.</p></details>
          <details><summary>Who can hear my voice notes?</summary><p>Only you, until you press “Share with team”. Then the people who joined with your invitation link can hear them.</p></details>
          <details><summary>What happens to what I add?</summary><p>Notes, photos and messages are stored for your demo home and deleted 14 days after you open it. You can delete everything sooner in the home’s details. Please don’t add anything confidential to a demo.</p></details>
          <details><summary>Where do the renovation numbers come from?</summary><p>They are national averages from the 2025 Cost vs. Value report, which compares what a job costs with what it adds at resale. Local numbers can be very different, so get quotes and ask an agent who knows the street.</p></details>
          <details><summary>Is 2841 Willow Creek Lane for sale?</summary><p>No. The address, the price, the teammates and the photos are all made up for the demo. You can replace them with a home of your own.</p></details>
        </div>
      </section>

      <footer className="foot">
        <div className="wrap"><img src="/brand/logo-light.webp" alt="MyRealtyAvatar" width={736} height={172} /><p>Avatars by My Avatar and Me</p><p>© 2026 MyRealtyAvatar</p></div>
      </footer>
    </>
  );
}
