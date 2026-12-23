import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SignIn } from "@/components/desk/signin";
import { areaOf, areaPath } from "@/lib/desk-types";
import { findAccount } from "@/lib/session";
import "@/styles/desk.css";

export const metadata: Metadata = { title: "Sign in | MyRealtyAvatar" };

export default async function Page() {
  await connection(); // see src/proxy.ts
  const account = await findAccount();
  if (account) redirect(areaPath[areaOf(account.role)]);
  return <SignIn />;
}
