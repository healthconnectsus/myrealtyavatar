"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AdvisorId } from "@/lib/types";
import type { Person } from "@/lib/desk-types";
import { advisor } from "@/lib/advisors";
import { NO_ROOM, Stage } from "../stage";
import { Glyph, type GlyphName } from "./glyph";
import type { Do } from "./use-desk";

export type Alert = { text: string; href: string };
export type Tools = { act: Do; say: (text: string) => void };

export const isoToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const plain = (iso: string) => new Date(`${iso}T12:00:00`);
export function due(iso: string | null) {
  if (!iso) return { text: "No date", late: false };
  const days = Math.round((plain(iso).getTime() - plain(isoToday()).getTime()) / 86400000);
  const text = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days === -1 ? "Yesterday" : days > 1 && days < 7 ? plain(iso).toLocaleDateString("en-US", { weekday: "long" }) : plain(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return { text, late: days < 0, soon: days <= 0 };
}
export const date = (time: string) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const greeting = () => {
  const hour = new Date().getHours();
  return hour < 5 || hour >= 18 ? "Good evening" : hour < 12 ? "Good morning" : "Good afternoon";
};

export function Tile({ label, value, sub, href, meter }: { label: string; value: string; sub: string; href?: string; meter?: number }) {
  const inside = <><span className="label">{label}</span><b>{value}</b>{meter !== undefined && <i className="meter"><i style={{ width: `${meter * 100}%` }} /></i>}<small>{sub}</small></>;
  return href ? <Link className="card tile" href={href}>{inside}</Link> : <div className="card tile">{inside}</div>;
}

export function Card({ title, link, className = "", children }: { title: string; link?: [string, string]; className?: string; children: ReactNode }) {
  return <section className={`card ${className}`}><div className="card-top"><h2>{title}</h2>{link && <Link href={link[1]}>{link[0]}</Link>}</div>{children}</section>;
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const Pill = ({ kind = "plain", children }: { kind?: "good" | "warn" | "bad" | "plain"; children: ReactNode }) => <span className={`pill ${kind}`}>{children}</span>;
export const Face = ({ name, photo }: { name: string; photo?: string | null }) => <span className="dface" aria-hidden="true">{photo ? <img src={photo} alt="" /> : name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?"}</span>;
export const Status = ({ status }: { status: Person["status"] | "paused" }) => <Pill kind={status === "active" ? "good" : status === "invited" ? "warn" : "bad"}>{{ active: "Active", invited: "Invited", suspended: "Suspended", paused: "Paused" }[status]}</Pill>;

/** The advisor says what matters today, from the numbers on this page. */
export function Brief({ who, title, children, actions }: { who: AdvisorId; title: string; children: ReactNode; actions: [string, string, GlyphName][] }) {
  return (
    <section className="brief" aria-label={`${advisor(who).name}’s briefing`}>
      <div className="brief-who"><Stage who={who} scene={NO_ROOM} muted /></div>
      <div className="brief-text">
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="brief-do">{actions.map(([name, href, glyph]) => <Link key={href} href={href}><Glyph name={glyph} />{name}</Link>)}</div>
      </div>
    </section>
  );
}

export function Sheet({ title, onClose, side = false, children }: { title: string; onClose: () => void; side?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  return (
    <dialog ref={box} className={side ? "sheet drawer" : "sheet"} aria-label={title} onClose={onClose} onClick={(event) => event.target === box.current && box.current?.close()}>
      <div className="sheet-in">
        <div className="sheet-top"><h2>{title}</h2><button className="ico" aria-label="Close" onClick={() => box.current?.close()}><Glyph name="close" /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export type Field = { name: string; label: string; type?: string; value?: string; options?: [string, string][]; optional?: boolean; hint?: string; wide?: boolean };
/** A short form. It stays open, with what was typed, when the server refuses. */
export function Form({ fields, button, onSend }: { fields: Field[]; button: string; onSend: (values: Record<string, string>) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        await onSend(Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>);
        setBusy(false);
      }}
    >
      {fields.map((field) => (
        <label key={field.name} className={field.wide ? "wide" : ""}>
          {field.label}
          {field.options ? (
            <select name={field.name} defaultValue={field.value}>{field.options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>
          ) : field.type === "long" ? (
            <textarea name={field.name} defaultValue={field.value} rows={4} required={!field.optional} />
          ) : (
            <input name={field.name} type={field.type ?? "text"} defaultValue={field.value} required={!field.optional} step={field.name === "baths" ? 0.5 : undefined} min={field.type === "number" ? 0 : undefined} />
          )}
          {field.hint && <small>{field.hint}</small>}
        </label>
      ))}
      <button className="dbtn main" disabled={busy}>{button}</button>
    </form>
  );
}

export type Made = { name: string; link: string | null; mailed?: boolean };
/** What came of an invitation: it was emailed, or the person sends the link by themselves. */
export function LinkBox({ link, name, mailed, say }: Made & { say: (text: string) => void }) {
  if (!link) return <p className="note-box">{name} is added. In this sample no email is sent. On a real account they’d get an email with a link to join.</p>;
  const url = `${location.origin}${link}`;
  return (
    <div className="note-box">
      {mailed ? <p><b>We emailed {name} an invitation.</b> The link in it works once, for 7 days, and lets them choose a password. If it doesn’t arrive, ask them to look in their spam folder, or send them the link yourself:</p>
        : <p>{mailed === false && <b>The email to {name} couldn’t be sent. </b>}Send this link to {name}. It works once, for 7 days, and lets them choose a password.</p>}
      <div className="copy"><input readOnly value={url} aria-label="Invitation link" onFocus={(event) => event.target.select()} /><button className="dbtn main" onClick={() => navigator.clipboard.writeText(url).then(() => say("Link copied"), () => say("Select the link and copy it"))}><Glyph name="link" />Copy</button></div>
    </div>
  );
}

export function Search({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="search"><Glyph name="search" /><input type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}
export function Pick<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (value: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([id, name]) => <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{name}</button>)}</div>;
}
