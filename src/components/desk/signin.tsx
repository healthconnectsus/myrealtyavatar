"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import type { Area } from "@/lib/desk-types";
import { call } from "../use-home";
import { Glyph, type GlyphName } from "./glyph";

function Gate({ children }: { children: ReactNode }) {
  return (
    <main className="gate">
      <div className="gate-photo"><img src="/house/front.webp" alt="" /></div>
      <div className="gate-in"><Link href="/"><img className="gate-logo" src="/brand/logo.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link>{children}</div>
    </main>
  );
}

function useSend(path: string) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const send = async (body: Record<string, unknown>, name = "form") => {
    setBusy(name);
    setError("");
    try {
      location.href = (await call(path, "POST", body)).to;
    } catch (problem) {
      setError((problem as Error).message);
      setBusy("");
    }
  };
  return { busy, error, send };
}
const values = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};

const samples: [Area, string, string, GlyphName][] = [
  ["user", "Buyer or seller", "One home, its numbers and the steps to a decision", "home"],
  ["admin", "Realtor", "A team of five, their clients and what’s due today", "people"],
  ["super", "Super admin", "Every agency, user and inquiry on the platform", "sliders"],
];

export function SignIn() {
  const form = useSend("/api/signin"), sample = useSend("/api/sandbox");
  return (
    <Gate>
      <h1>Sign in</h1>
      <form className="form" onSubmit={(event) => form.send(values(event))}>
        <label className="wide">Email<input name="email" type="email" autoComplete="username" required /></label>
        <label className="wide">Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {form.error && <p className="form-error" role="alert">{form.error}</p>}
        <button className="dbtn main" disabled={!!form.busy}>{form.busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="sub">Forgot your password? Ask the person who invited you for a new link.</p>
      <h2>Look around first</h2>
      <p className="sub">Open a sample as any of these. No account needed, and everybody in it is made up.</p>
      <div className="gate-roles">
        {samples.map(([area, name, about, glyph]) => <button key={area} disabled={!!sample.busy} onClick={() => sample.send({ area }, area)}><Glyph name={glyph} /><span><b>{sample.busy === area ? "Opening…" : name}</b><small>{about}</small></span></button>)}
      </div>
      {sample.error && <p className="form-error" role="alert">{sample.error}</p>}
    </Gate>
  );
}

type TeamInvite = { email: string; from: string; home: string; /** Whether this address has an account, and whether it is signed in here. */ account: "none" | "closed" | "open"; other: string };
export function Register({ token, invite }: { token: string; invite: TeamInvite | null }) {
  const { busy, error, send } = useSend("/api/register");
  if (!invite) return <Gate><h1>This invitation has expired</h1><p>It may have been used already or taken back. Ask the person who invited you to send it again.</p><Link className="dbtn main" href="/signin">Go to sign in</Link></Gate>;
  return (
    <Gate>
      <h1>Join {invite.from}’s team</h1>
      <p>{invite.home && <>It’s about {invite.home}. </>}You’ll see the notes, photos and numbers the team shares, and they’ll see what you share.</p>
      <form className="form" onSubmit={(event) => send({ token, ...values(event) })}>
        {invite.account === "none" && <label className="wide">Your name<input name="name" autoComplete="name" required maxLength={60} autoFocus /></label>}
        <label className="wide">Email<input type="email" value={invite.email} readOnly autoComplete="username" /></label>
        {invite.account === "none" && <label className="wide">Choose a password<input name="password" type="password" autoComplete="new-password" minLength={10} required /><small>At least 10 characters</small></label>}
        {invite.account === "closed" && <label className="wide">Password<input name="password" type="password" autoComplete="current-password" required autoFocus /><small>You already have an account with this email. Sign in to join.</small></label>}
        {invite.other && <p className="sub wide">You’re signed in here as {invite.other}. Joining signs you out of that account.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="dbtn main" disabled={!!busy}>{busy ? "Joining…" : invite.account === "none" ? "Create my account and join" : "Join the team"}</button>
      </form>
      <p className="sub">By joining you agree to the <Link href="/terms">terms</Link> and the <Link href="/privacy">privacy policy</Link>.</p>
    </Gate>
  );
}

export function Welcome({ token, invite }: { token: string; invite: { name: string; email: string; agency: string | null; role: string } | null }) {
  const { busy, error, send } = useSend("/api/welcome");
  if (!invite) return <Gate><h1>This link has expired</h1><p>It may have been used already. Ask the person who invited you for a new one.</p><Link className="dbtn main" href="/signin">Go to sign in</Link></Gate>;
  return (
    <Gate>
      <h1>{invite.name ? `Welcome, ${invite.name.split(" ")[0]}` : "Welcome"}</h1>
      <p>Choose a password to open your dashboard{invite.agency ? ` with ${invite.agency}` : ""}. Your role: {invite.role.toLowerCase()}.</p>
      <form className="form" onSubmit={(event) => send({ token, ...values(event) })}>
        <label className="wide">Your name<input name="name" defaultValue={invite.name} autoComplete="name" required maxLength={60} /></label>
        <label className="wide">Email<input name="email" type="email" defaultValue={invite.email} readOnly={!!invite.email} autoComplete="username" required /></label>
        <label className="wide">Password<input name="password" type="password" autoComplete="new-password" minLength={10} required /><small>At least 10 characters</small></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="dbtn main" disabled={!!busy}>{busy ? "Opening…" : "Open my dashboard"}</button>
      </form>
    </Gate>
  );
}
