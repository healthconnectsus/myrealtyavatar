import type { Metadata } from "next";
import { connection } from "next/server";
import { Workspace } from "@/components/workspace";
import "@/styles/app.css";
import "@/styles/deck.css";

export const metadata: Metadata = { title: "Demo home | MyRealtyAvatar", robots: { index: false } };

export default async function Page() {
  await connection(); // see src/proxy.ts
  return <Workspace />;
}
