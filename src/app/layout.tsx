import type { Metadata, Viewport } from "next";
import "@/styles/base.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.myrealtyavatar.com"),
  title: "MyRealtyAvatar | An expert at every viewing",
  description: "A talking real estate advisor for buyers and sellers. Keep voice notes and photos, tell your team what changed, see which renovations pay back, and build the seller’s presentation.",
  icons: { icon: "/brand/icon.png" },
  openGraph: { title: "MyRealtyAvatar", description: "Bring an expert to every viewing.", images: ["/house/front.webp"] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#5a55b8" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
