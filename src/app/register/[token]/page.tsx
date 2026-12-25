import type { Metadata } from "next";
import { connection } from "next/server";
import { Register } from "@/components/desk/signin";
import { findAccount } from "@/lib/session";
import { findTeamInvite } from "@/lib/team-invite";
import "@/styles/desk.css";

export const metadata: Metadata = { title: "Join the team | MyRealtyAvatar", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  await connection(); // see src/proxy.ts
  const { token } = await params;
  const [invite, account] = await Promise.all([findTeamInvite(token), findAccount()]);
  if (!invite) return <Register token={token} invite={null} />;
  const { email, from, account_id } = invite;
  return (
    <Register
      token={token}
      invite={{ email, from, home: invite.is_sample ? "" : `${invite.address}, ${invite.city}`, account: !account_id ? "none" : account?.id === account_id ? "open" : "closed", other: account && account.id !== account_id ? account.email : "" }}
    />
  );
}
