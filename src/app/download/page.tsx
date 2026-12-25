import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { SiteFooter } from "@/components/site-footer";
import "@/styles/landing.css";

/** The build in public/download. Change all three together; the fingerprint is `sha256sum` of the file. */
const app = { version: "0.2", megabytes: 16, sha256: "aa51aa7edfe780053d439bfa46b814b3274352cdb74917fc1249f4b7cbd15b04" };
const file = "/download/MyRealtyAvatar.apk";
const address = "https://myrealtyavatar.vercel.app/download";
const lead = "Your advisor in your pocket: talk to Nina, film a tour in your own voice, measure how loud a room is, and line homes up side by side.";

export const metadata: Metadata = { title: "Android app | MyRealtyAvatar", description: lead };

export default async function DownloadPage() {
  const code = await QRCode.toString(address, { type: "svg", margin: 0, color: { dark: "#1c1930", light: "#0000" } });
  return (
    <>
      <div className="info-top"><header className="top"><Link href="/"><img src="/brand/logo.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link><Link className="btn" href="/home"><span className="long">Open the </span>demo</Link></header></div>
      <main className="info get">
        <h1>MyRealtyAvatar for Android</h1>
        <p className="info-lead">{lead}</p>
        <div className="get-row">
          <div>
            <a className="btn hot big" href={file} download>Download the app</a>
            <p className="hint">Version {app.version}, {app.megabytes} MB, for Android 8 and newer. A test version: it isn’t in Google Play yet.</p>
          </div>
          <figure>
            <div dangerouslySetInnerHTML={{ __html: code }} />
            <figcaption className="hint">On a computer? Point your phone’s camera here.</figcaption>
          </figure>
        </div>
        <img className="get-shots" src="/download/screens.webp" alt="Four screens of the app: the advisor Nina, a tour playing back, two homes side by side, and the loudness check." width={2268} height={1170} />
        <h2>How to install it</h2>
        <ol>
          <li>Open this page on your Android phone and tap <b>Download the app</b>.</li>
          <li>Open the file when the download ends. Your phone asks whether your browser may install apps: choose <b>Settings</b> and allow it. That question is normal for any app from outside Google Play.</li>
          <li>Tap <b>Install</b>, then <b>Open</b>.</li>
        </ol>
        <p>To update, download and install the new version over the old one. Your tours, notes and photos stay.</p>
        <h2>What’s inside</h2>
        <ul>
          <li><b>Ask.</b> Talk or type to four advisors. They answer aloud with the figures for your own home.</li>
          <li><b>Tour.</b> Talk while you take photos. It plays back as one film that you can send.</li>
          <li><b>Sun finder.</b> The sun’s path over your camera, and the hours it reaches a window.</li>
          <li><b>Loudness.</b> Fifteen seconds of listening tell you how loud a room is. Nothing is recorded.</li>
          <li><b>Decide.</b> Payment, rent or buy, the market, and a scale where two advisors argue both sides.</li>
          <li><b>Side by side.</b> Every home you look at on the same figures.</li>
          <li><b>Home brief.</b> A two-page PDF of the home to send to your partner or your agent.</li>
          <li><b>Team.</b> Share a tour, a note or photos. The people you invite only need a browser.</li>
        </ul>
        <h2>What it asks for, and why</h2>
        <ul>
          <li><b>Camera</b> for tour photos and the sun finder.</li>
          <li><b>Microphone</b> for your voice on a tour, voice notes, spoken questions and the loudness check.</li>
          <li><b>Rough location</b> for the sun finder only. The app works without it.</li>
          <li><b>Notifications</b> only if you turn on the alert for mortgage rates.</li>
        </ul>
        <p>What you make stays on your phone until you share it. The same <Link href="/privacy">privacy policy</Link> and <Link href="/ai">AI notes</Link> apply as on this site, and the advisors’ answers are information, not professional advice.</p>
        <h2>Check the file</h2>
        <p className="hint get-print">SHA-256: {app.sha256}</p>
        <p>Trouble installing? <Link href="/contact">Write to us</Link> with your phone’s model.</p>
      </main>
      <SiteFooter />
    </>
  );
}
