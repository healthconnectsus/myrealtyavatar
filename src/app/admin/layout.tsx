import type { Metadata } from "next";
import { Suspense } from "react";
import { Desk } from "@/components/desk/desk";
import "@/styles/desk.css";

export const metadata: Metadata = { title: "Dashboard | MyRealtyAvatar", robots: { index: false } };

/** The layout holds the whole dashboard, so moving between its pages keeps what is loaded. */
export default function Layout() {
  return <Suspense><Desk area="admin" /></Suspense>;
}
