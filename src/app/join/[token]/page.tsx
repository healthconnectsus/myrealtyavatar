import type { Metadata } from "next";
import { Join } from "@/components/join";
import { one } from "@/lib/db";
import { findMe } from "@/lib/home";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Join the team | MyRealtyAvatar", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const home = await one<{ id: string; address: string; city: string; owner: string }>(
    `select h.id, h.address, h.city, m.name as owner from home h join member m on m.home_id = h.id and m.is_owner
     where h.invite_token = $1 and h.expires_at > now()`,
    [token],
  );
  const me = await findMe();
  return (
    <Join
      token={token}
      home={home ? { address: home.address, city: home.city, owner: home.owner === "You" ? "Someone" : home.owner } : null}
      already={!!home && me?.home_id === home.id}
      leaving={!!home && !!me && me.home_id !== home.id}
    />
  );
}
