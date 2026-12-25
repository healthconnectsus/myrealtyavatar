import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { pages, updated } from "@/lib/pages";
import "@/styles/landing.css";

type Props = { params: Promise<{ page: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(pages).map((page) => ({ page }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = pages[(await params).page];
  return { title: `${page.title} | MyRealtyAvatar`, description: page.lead };
}

export default async function InfoPage({ params }: Props) {
  const page = pages[(await params).page];
  if (!page) notFound();
  return (
    <>
      <div className="info-top"><header className="top"><Link href="/"><img src="/brand/logo.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link><Link className="top-app" href="/download"><span className="long">Get the </span>app</Link><Link className="btn" href="/home"><span className="long">Open the </span>demo</Link></header></div>
      <main className="info">
        <h1>{page.title}</h1>
        <p className="info-lead">{page.lead}</p>
        {page.dated && <p className="hint">Last updated {updated}</p>}
        {page.body}
      </main>
      <SiteFooter />
    </>
  );
}
