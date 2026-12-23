import type { Metadata } from "next";
import { Workspace } from "@/components/workspace";
import "@/styles/app.css";
import "@/styles/deck.css";

export const metadata: Metadata = { title: "Demo home | MyRealtyAvatar", robots: { index: false } };

export default function Page() {
  return <Workspace />;
}
