import type { Metadata } from "next";
import { Decide } from "@/components/decide";
import "@/styles/decide.css";

export const metadata: Metadata = { title: "Walk through and decide | MyRealtyAvatar", robots: { index: false } };

export default function Page() {
  return <Decide />;
}
