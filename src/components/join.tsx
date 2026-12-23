"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function Join({ token, home, already, leaving }: { token: string; home: { address: string; city: string; owner: string } | null; already: boolean; leaving: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <main className="join">
      <div className="join-photo arch"><img src="/house/front.webp" alt="" /></div>
      <div className="join-card">
        <Link href="/"><img className="logo" src="/brand/logo.webp" alt="MyRealtyAvatar" /></Link>
        {!home ? (
          <>
            <h1>This invitation has expired</h1>
            <p>Ask your teammate for a new link, or open a demo home of your own.</p>
            <Link className="btn hot" href="/home">Open a demo home</Link>
          </>
        ) : already ? (
          <>
            <h1>You’re already on this team</h1>
            <p>To see it from a teammate’s side, open the link on your phone or in a private window.</p>
            <Link className="btn hot" href="/home">Back to {home.address}</Link>
          </>
        ) : (
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setError("");
              const response = await fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, name }) }).catch(() => null);
              if (response?.ok) return router.push(new URLSearchParams(location.search).has("walk") ? "/decide" : "/home");
              setError((await response?.json().catch(() => null))?.error ?? "Couldn’t reach the site. Try again.");
              setBusy(false);
            }}
          >
            <h1>Join the team for {home.address}</h1>
            <p>{home.owner} shares notes, photos and updates about this home in {home.city}. You’ll see everything they share, and they’ll see what you share.</p>
            <label className="field">Your name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required autoFocus autoComplete="given-name" /></label>
            {leaving && <p className="hint">You have another demo home open in this browser. Joining replaces it here.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn hot" disabled={busy}>{busy ? "Joining…" : "Join the team"}</button>
            <p className="hint">By joining you agree to the <Link href="/terms">terms</Link> and the <Link href="/privacy">privacy policy</Link>.</p>
          </form>
        )}
      </div>
    </main>
  );
}
