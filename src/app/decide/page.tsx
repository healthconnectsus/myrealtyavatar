import type { Metadata } from "next";
import { connection } from "next/server";
import { Decide } from "@/components/decide";
import "@/styles/decide.css";

export const metadata: Metadata = { title: "Walk through and decide | MyRealtyAvatar", robots: { index: false } };

export default async function Page() {
  await connection(); // see src/proxy.ts
  return <Decide />;
}
