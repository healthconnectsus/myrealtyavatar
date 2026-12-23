import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignIn } from "@/components/desk/signin";
import { areaOf, areaPath } from "@/lib/desk-types";
import { findAccount } from "@/lib/session";
import "@/styles/desk.css";

export const metadata: Metadata = { title: "Sign in | MyRealtyAvatar" };

export default async function Page() {
  const account = await findAccount();
  if (account) redirect(areaPath[areaOf(account.role)]);
  return <SignIn />;
}
