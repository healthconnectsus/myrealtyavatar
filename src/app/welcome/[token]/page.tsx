import type { Metadata } from "next";
import { connection } from "next/server";
import { Welcome } from "@/components/desk/signin";
import { findInvite } from "@/lib/account";
import { roleName } from "@/lib/desk-types";
import "@/styles/desk.css";

export const metadata: Metadata = { title: "Welcome | MyRealtyAvatar", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  await connection(); // see src/proxy.ts
  const { token } = await params;
  const invite = await findInvite(token);
  return <Welcome token={token} invite={invite ? { name: invite.name, email: invite.email, agency: invite.agency, role: roleName[invite.role] } : null} />;
}
