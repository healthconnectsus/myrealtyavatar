import type { Metadata } from "next";
import Link from "next/link";
import { DeckPlayer } from "@/components/deck-player";
import { readDeck } from "@/lib/home";
import "@/styles/deck.css";

export const metadata: Metadata = { title: "Presentation | MyRealtyAvatar", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const data = await readDeck((await params).token);
  if (!data)
    return (
      <main className="closed">
        <h1>This presentation isn’t published</h1>
        <p>The link has expired, or the person who made it took it offline. Ask them for a new one.</p>
        <Link className="btn" href="/">Go to MyRealtyAvatar</Link>
      </main>
    );
  return <DeckPlayer data={data} full />;
}
