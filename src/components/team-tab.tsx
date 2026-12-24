"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { HomeState, Member } from "@/lib/types";
import { Clip } from "./clip";
import { Icon, type IconName } from "./icon";
import { call } from "./use-home";
import type { Tools } from "./workspace";

export function ago(time: string) {
  const minutes = Math.round((Date.now() - new Date(time).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const sampleFaces: Record<string, string> = { Emma: "elena", Daniel: "lukas" };
export function Face({ member }: { member: Pick<Member, "name" | "sample" | "online"> }) {
  const file = member.sample && sampleFaces[member.name];
  return <span className={`face ${member.online ? "online" : ""}`}>{file ? <img src={`/avatar/${file}.jpg`} alt="" /> : member.name.slice(0, 1).toUpperCase()}</span>;
}
const icons: Record<string, IconName> = { note: "mic", photo: "photo", value: "chart", deck: "deck", home: "pencil", join: "team", message: "talk" };

export async function copy(text: string, tools: Tools, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    tools.toast(done);
  } catch {
    window.prompt("Copy this link", text);
  }
}

export function TeamTab({ home, tools }: { home: HomeState; tools: Tools }) {
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const inviteTo = (to: string) => tools.act(() => call("/api/invites", "POST", { email: to }), `Invitation sent to ${to}`);
  const [qr, setQr] = useState("");
  const [link, setLink] = useState("");
  const [alerts, setAlerts] = useState<string>("unsupported");
  const [name, setName] = useState(home.me.name === "You" ? "" : home.me.name);
  useEffect(() => {
    const url = `${location.origin}/join/${home.inviteToken}`;
    setLink(url);
    import("qrcode").then((code) => code.toString(url, { type: "svg", margin: 0, color: { dark: "#1c1930", light: "#0000" } })).then(setQr);
    if ("Notification" in window) setAlerts(Notification.permission);
  }, [home.inviteToken]);

  return (
    <>
      <h1>Everyone knows what you know</h1>
      <div className="invite">
        <div className="qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: qr }} />
        <div>
          <b>Bring in your partner, your agent or your lender</b>
          <p>Scan this with your phone to try it: record a note there and watch it arrive here. Anyone with the link can join.</p>
          <div className="row"><button className="btn hot" onClick={() => copy(link, tools, "Invitation link copied")}><Icon name="link" />Copy the link</button>
            {home.me.is_owner && <button className="link" onClick={() => tools.act(() => call("/api/home", "PATCH", { newInvite: true }), "New link ready. The old one no longer works.")}>Make a new link</button>}
            {alerts === "default" && <button className="btn" onClick={async () => setAlerts(await Notification.requestPermission())}><Icon name="bell" />Alert me</button>}
            {alerts === "granted" && <span className="hint">Alerts are on while this page is open.</span>}
          </div>
        </div>
      </div>
      {home.me.is_owner && (home.me.account ? (
        <form
          className="naming"
          onSubmit={async (event) => {
            event.preventDefault();
            setSending(true);
            if (await inviteTo(email.trim())) setEmail("");
            setSending(false);
          }}
        >
          <input type="email" aria-label="Teammate’s email" aria-describedby="invite-hint" placeholder="Teammate’s email" value={email} maxLength={120} required onChange={(event) => setEmail(event.target.value)} />
          <button className="btn hot" disabled={sending}><Icon name="send" />{sending ? "Sending…" : "Send invitation"}</button>
        </form>
      ) : null)}
      {home.me.is_owner && <p className="hint" id="invite-hint">{home.me.account ? "They get an email with your name and email address, and a link to register and join this team." : <><Link href="/signin">Sign in</Link> to invite people by email.</>}</p>}
      {home.invited.length > 0 && (
        <ul className="people invited">
          {home.invited.map((person) => (
            <li key={person.id}><Face member={{ name: person.email, sample: false, online: false }} /><span><b>{person.email}</b><span>Invited, not here yet{" "}
              {home.me.account && <button className="link" onClick={() => inviteTo(person.email)}>Send again</button>}{" "}
              <button className="link" onClick={() => tools.act(() => call(`/api/invites/${person.id}`, "DELETE"), "Invitation taken back")}>Take back</button></span></span></li>
          ))}
        </ul>
      )}
      <ul className="people">
        {home.members.map((member) => (
          <li key={member.id}><Face member={member} /><span><b>{member.name}{member.me && member.name !== "You" ? " (you)" : ""}</b>{member.sample ? `${member.role}, sample teammate` : member.online ? "Here now" : member.role || "Away"}
            {home.me.is_owner && !member.me && !member.sample && !member.agent && <button className="link" onClick={() => confirm(`Remove ${member.name} from the team? What they shared stays, and the invitation link changes.`) && tools.act(() => call(`/api/members/${member.id}`, "DELETE"), `${member.name} no longer has access`)}>Remove</button>}</span></li>
        ))}
      </ul>
      {home.me.name === "You" && (
        <form className="naming" onSubmit={(event) => { event.preventDefault(); if (name.trim()) tools.act(() => call("/api/home", "PATCH", { name }), "Your team sees your name now"); }}>
          <input aria-label="Your name" placeholder="Add your name, so the team knows it’s you" value={name} maxLength={40} onChange={(event) => setName(event.target.value)} /><button className="btn">Save</button>
        </form>
      )}
      <form
        className="post"
        onSubmit={async (event) => {
          event.preventDefault();
          if (message.trim() && (await tools.act(() => call("/api/messages", "POST", { text: message })))) setMessage("");
        }}
      >
        <input aria-label="Message to the team" placeholder="Tell the team something" value={message} maxLength={500} onChange={(event) => setMessage(event.target.value)} />
        <button className="round send" aria-label="Send to the team"><Icon name="send" /></button>
      </form>
      <ol className="feed">
        {home.events.map((event) => {
          const note = event.kind === "note" && home.notes.find((item) => item.id === event.ref);
          return (
            <li key={event.id} className={!event.mine && event.id > home.me.seen ? "new" : ""}>
              <span className="feed-icon"><Icon name={icons[event.kind] ?? "check"} /></span>
              <div>
                <p><b>{event.mine ? "You" : event.author}</b> {event.kind === "note" ? "shared a note" : event.kind === "message" ? "" : event.text}<time>{ago(event.created_at)}</time></p>
                {(event.kind === "message" || event.kind === "note") && <p className={event.kind === "message" ? "said" : "titled"}>{event.text}</p>}
                {note && note.audio && <Clip src={note.audio} seconds={note.seconds} seed={note.id} label={note.title} />}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
