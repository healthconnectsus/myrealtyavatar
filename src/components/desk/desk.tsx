"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { areaPath, roleName, type AdminDesk, type Area, type Desk as Data, type SuperDesk, type UserDesk } from "@/lib/desk-types";
import { advisor } from "@/lib/advisors";
import { call } from "../use-home";
import { AdminActivity, AdminAdvisor, adminAlerts, AdminClients, AdminOverview, AdminTeam } from "./admin-pages";
import { Glyph, type GlyphName } from "./glyph";
import { Round, roundOf } from "./round";
import { SuperAdvisors, SuperAgencies, superAlerts, SuperAnalytics, SuperInquiries, SuperOverview, SuperSystem, SuperUsers } from "./super-pages";
import { Card, count, Face, Form, type Alert, type Tools } from "./ui";
import { useDesk } from "./use-desk";
import { advisorOf, tool, userAlerts, UserArea } from "./user-pages";

type Item = { name: string; href: string; glyph: GlyphName; badge?: number };
type Page = { title: string; sub?: string; body: ReactNode };
export const sampleRoles: [Area, string][] = [["user", "Buyer or seller"], ["admin", "Realtor"], ["super", "Super admin"]];

const account: Item = { name: "My account", href: "/account", glyph: "person" };
function navOf(desk: Data): [string, Item[]][] {
  const at = (area: Area, items: Item[]) => items.map((item) => ({ ...item, href: item.href.startsWith("/home?") ? item.href : `${areaPath[area]}${item.href}` }));
  if (desk.area === "user") {
    const open = desk.tasks.filter((task) => !task.done_at).length;
    return [
      ["My decision", at("user", [{ name: "Overview", href: "", glyph: "home" }, { name: "Decide", href: "/decide", glyph: "scale", badge: desk.decision.counter && !desk.decision.answer ? 1 : 0 }, { name: "Market", href: "/market", glyph: "chart" }, { name: "Homes", href: "/homes", glyph: "compare" }, { name: "Numbers", href: "/numbers", glyph: "calc" }, { name: "Plan", href: "/plan", glyph: "plan", badge: open }])],
      [`With ${advisor(advisorOf(desk)).name}`, at("user", [{ name: "Talk", href: tool(desk, "talk"), glyph: "talk" }, { name: "Notes", href: tool(desk, "notes"), glyph: "mic" }, { name: "Photos", href: tool(desk, "photos"), glyph: "photo" }, { name: "Team", href: tool(desk, "team"), glyph: "people" }, { name: "Presentation", href: tool(desk, "deck"), glyph: "deck" }])],
      ["My space", at("user", [account])],
    ];
  }
  if (desk.area === "admin")
    return [
      ["Agency", at("admin", [{ name: "Overview", href: "", glyph: "home" }, { name: "Morning round", href: "/round", glyph: "round", badge: roundOf(desk).length }, { name: "Clients", href: "/clients", glyph: "people", badge: adminAlerts(desk).length }, { name: "Activity", href: "/activity", glyph: "pulse" }, { name: "Team", href: "/team", glyph: "building" }])],
      ["My advisor", at("admin", [{ name: "Advisor", href: "/advisor", glyph: "face" }])],
      ["My space", at("admin", [account])],
    ];
  return [
    ["Super admin", at("super", [{ name: "Overview", href: "", glyph: "home" }, { name: "Analytics", href: "/analytics", glyph: "chart" }, { name: "Inquiries", href: "/inquiries", glyph: "mail", badge: desk.inquiries.filter((item) => item.status === "new").length }, { name: "Agencies", href: "/agencies", glyph: "building" }, { name: "Users", href: "/users", glyph: "people" }, { name: "Advisors", href: "/advisors", glyph: "face" }, { name: "System", href: "/system", glyph: "sliders" }])],
    ["My space", at("super", [account])],
  ];
}

const alertsOf = (desk: Data): Alert[] => (desk.area === "user" ? userAlerts(desk) : desk.area === "admin" ? adminAlerts(desk) : superAlerts(desk));

function pageOf(desk: Data, page: string, query: URLSearchParams, tools: Tools): Page | null {
  if (page === "account") return { title: "My account", body: <Account desk={desk} tools={tools} /> };
  if (desk.area === "user") {
    const title = ({ "": "Overview", decide: "Decide", market: "Market", homes: "Homes", numbers: "Numbers", plan: "Plan" } as Record<string, string>)[page];
    return title ? { title, sub: desk.agency?.greeting, body: <UserArea desk={desk} tools={tools} page={page} /> } : null;
  }
  if (desk.area === "admin")
    return ({
      "": { title: "Overview", sub: desk.agency.name, body: <AdminOverview desk={desk} tools={tools} /> },
      round: { title: "Morning round", body: <Round desk={desk} tools={tools} /> },
      clients: { title: "Clients", body: <AdminClients desk={desk} tools={tools} open={query.get("c")} /> },
      activity: { title: "Activity", body: <AdminActivity desk={desk} /> },
      team: { title: "Team", body: <AdminTeam desk={desk} tools={tools} /> },
      advisor: { title: "Advisor", body: <AdminAdvisor desk={desk} tools={tools} /> },
    } as Record<string, Page>)[page];
  return ({
    "": { title: "Overview", body: <SuperOverview desk={desk} /> },
    analytics: { title: "Analytics", body: <SuperAnalytics desk={desk} /> },
    inquiries: { title: "Inquiries", body: <SuperInquiries desk={desk} tools={tools} /> },
    agencies: { title: "Agencies", body: <SuperAgencies key={query.get("new")} desk={desk} tools={tools} start={query.has("new")} /> },
    users: { title: "Users", body: <SuperUsers key={query.get("show")} desk={desk} tools={tools} show={query.get("show")} /> },
    advisors: { title: "Advisors", body: <SuperAdvisors desk={desk} tools={tools} /> },
    system: { title: "System", body: <SuperSystem desk={desk} /> },
  } as Record<string, Page>)[page];
}

export function Desk({ area }: { area: Area }) {
  const { desk, problem, busy, toast, say, reload, refresh, act } = useDesk(area);
  const path = usePathname();
  const query = useSearchParams();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [pop, setPop] = useState<"bell" | "me" | null>(null);
  const [finding, setFinding] = useState(false);
  const page = path.slice(areaPath[area].length).replace(/^\//, "");
  const tools: Tools = { act, say };
  const shown = desk && pageOf(desk, page, query, tools);

  useEffect(() => {
    setMenu(false);
    setPop(null);
  }, [path, query]);
  useEffect(() => {
    if (problem?.status === 401) router.replace("/signin");
  }, [problem, router]);
  useEffect(() => {
    document.title = `${shown?.title ?? "Dashboard"} | MyRealtyAvatar`;
  }, [shown?.title]);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setFinding(true);
      } else if (event.key === "Escape") {
        setPop(null);
        setMenu(false);
      }
    };
    const away = (event: PointerEvent) => !(event.target as Element).closest?.(".pop-box") && setPop(null);
    addEventListener("keydown", keys);
    addEventListener("pointerdown", away);
    return () => {
      removeEventListener("keydown", keys);
      removeEventListener("pointerdown", away);
    };
  }, []);

  if (!desk)
    return (
      <main className="desk-wait">
        <img src="/brand/logo.webp" alt="MyRealtyAvatar" width={736} height={172} />
        {problem && problem.status !== 401 ? <><p role="alert">{problem.text}</p><div className="bar tools"><button className="dbtn main" onClick={reload}>Try again</button><Link className="dbtn" href="/signin">Go to sign in</Link></div></> : <p>Opening your dashboard…</p>}
      </main>
    );

  const nav = navOf(desk);
  const alerts = alertsOf(desk);
  const signOut = async () => {
    try {
      await call("/api/signout", "POST");
      location.href = "/signin";
    } catch (error) {
      say((error as Error).message);
    }
  };
  const viewAs = async (next: Area) => {
    try {
      router.push((await call("/api/sandbox", "POST", { area: next })).to);
    } catch (error) {
      say((error as Error).message);
    }
  };
  return (
    <div className={`desk ${menu ? "menu-open" : ""}`}>
      <a className="skip" href="#page">Skip to the page</a>
      <aside className="side" id="menu">
        <Link href={areaPath[area]} className="side-logo"><img src="/brand/logo.webp" alt="MyRealtyAvatar" width={736} height={172} /></Link>
        <button className="find" onClick={() => setFinding(true)}><Glyph name="search" />Find anything<kbd>Ctrl K</kbd></button>
        {nav.map(([title, items]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            {items.map((item) => (
              <Link key={item.name} href={item.href} aria-current={item.href === path ? "page" : undefined}><Glyph name={item.glyph} />{item.name}{!!item.badge && <i>{item.badge}</i>}</Link>
            ))}
          </nav>
        ))}
        <div className="side-end"><Link href="/">Website <Glyph name="out" /></Link><button onClick={signOut}>{desk.me.sandbox ? "Leave the sample" : "Sign out"}</button></div>
      </aside>
      <button className="shade" aria-label="Close the menu" tabIndex={menu ? 0 : -1} onClick={() => setMenu(false)} />
      <div className="desk-main">
        <header className="desk-top">
          <button className="ico burger" aria-label="Menu" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(true)}><Glyph name="menu" /></button>
          <div className="desk-title">
            <h1>{shown?.title ?? "Page not found"}</h1>
            {page === "" && <p>{alerts.length ? <button onClick={() => setPop("bell")}>{count(alerts.length, "item needs", "items need")} your attention</button> : "You’re all caught up"}</p>}
          </div>
          <div className="desk-tools">
            {desk.me.sandbox && <label className="view-as"><span>Sample data, view as</span><select value={area} onChange={(event) => viewAs(event.target.value as Area)}>{sampleRoles.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
            <Link className="dbtn site" href="/">Website <Glyph name="out" /></Link>
            <button className={`ico ${busy ? "spin" : ""}`} aria-label="Refresh" onClick={reload}><Glyph name="refresh" /></button>
            <div className="pop-box">
              <button className="ico" aria-label={`Notifications, ${alerts.length}`} aria-expanded={pop === "bell"} onClick={() => setPop(pop === "bell" ? null : "bell")}><Glyph name="bell" />{alerts.length > 0 && <i>{alerts.length}</i>}</button>
              {pop === "bell" && <div className="pop"><b>Needs your attention</b>{alerts.length ? alerts.slice(0, 8).map((item, i) => <Link key={i} href={item.href} onClick={() => setPop(null)}>{item.text}</Link>) : <p>You’re all caught up.</p>}</div>}
            </div>
            <div className="pop-box">
              <button className="me" aria-label="Your account" aria-expanded={pop === "me"} onClick={() => setPop(pop === "me" ? null : "me")}><Face name={desk.me.name} photo={desk.me.photo} /></button>
              {pop === "me" && <div className="pop"><b>{desk.me.name}</b><small>{roleName[desk.me.role]}</small><Link href={`${areaPath[area]}/account`}>My account</Link><button onClick={signOut}>{desk.me.sandbox ? "Leave the sample" : "Sign out"}</button></div>}
            </div>
          </div>
        </header>
        <main id="page" className="page">
          {shown?.sub && page === "" && <p className="page-sub">{shown.sub}</p>}
          {shown?.body ?? <section className="card"><p className="empty">There’s nothing at this address. Pick a page from the menu.</p></section>}
        </main>
      </div>
      {finding && <Finder desk={desk} nav={nav} onClose={() => setFinding(false)} />}
      <div className="desk-toast" role="status">{toast && <p>{toast}</p>}</div>
    </div>
  );
}

function Finder({ desk, nav, onClose }: { desk: Data; nav: [string, Item[]][]; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  const all: { name: string; hint: string; href: string }[] = [
    ...nav.flatMap(([title, items]) => items.map((item) => ({ name: item.name, hint: title, href: item.href }))),
    ...(desk.area === "admin" ? desk.clients.map((client) => ({ name: client.name, hint: `Client${client.area && `, ${client.area}`}`, href: `/admin/clients?c=${client.id}` })) : []),
    ...(desk.area === "admin" ? desk.people.map((person) => ({ name: person.name, hint: roleName[person.role], href: "/admin/team" })) : []),
    ...(desk.area === "super" ? desk.agencies.map((agency) => ({ name: agency.name, hint: "Agency", href: "/super/agencies" })) : []),
    ...(desk.area === "super" ? desk.inquiries.map((item) => ({ name: item.name, hint: item.topic, href: "/super/inquiries" })) : []),
    ...(desk.area === "user" ? desk.listings.map((item) => ({ name: item.address, hint: "Home", href: "/dashboard/homes" })) : []),
    ...(desk.area === "user" ? desk.tasks.map((task) => ({ name: task.title, hint: "Step", href: "/dashboard/plan" })) : []),
  ];
  const found = all.filter((item) => `${item.name} ${item.hint}`.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8);
  const go = (href: string) => {
    box.current?.close();
    router.push(href);
  };
  return (
    <dialog ref={box} className="finder" aria-label="Find anything" onClose={onClose} onClick={(event) => event.target === box.current && box.current?.close()}>
      <form onSubmit={(event) => { event.preventDefault(); if (found[at]) go(found[at].href); }}>
        <label className="search"><Glyph name="search" /><input autoFocus aria-label="Find a page, person or home" placeholder="Find a page, person or home" value={text} onChange={(event) => { setText(event.target.value); setAt(0); }}
          onKeyDown={(event) => { const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (step) { event.preventDefault(); setAt((now) => Math.max(0, Math.min(found.length - 1, now + step))); } }} /></label>
        <ul>{found.map((item, i) => <li key={`${item.name}${item.href}${i}`}><button type="button" className={i === at ? "at" : ""} onPointerEnter={() => setAt(i)} onClick={() => go(item.href)}><b>{item.name}</b><small>{item.hint}</small></button></li>)}</ul>
        {!found.length && <p className="empty">Nothing found for “{text}”.</p>}
      </form>
    </dialog>
  );
}

function Account({ desk, tools }: { desk: UserDesk | AdminDesk | SuperDesk; tools: Tools }) {
  return (
    <div className="two-up">
      <Card title="About you">
        <div className="who big"><Face name={desk.me.name} photo={desk.me.photo} /><span><b>{desk.me.name}</b><small>{roleName[desk.me.role]}{desk.area !== "super" && desk.agency ? `, ${desk.agency.name}` : ""}</small></span></div>
        <Form key={desk.me.name} button="Save name" fields={[{ name: "name", label: "Name", value: desk.me.name, wide: true }]} onSend={(values) => tools.act({ do: "me.update", ...values }, "Name saved")} />
        <p className="sub">You sign in as {desk.me.email}.</p>
      </Card>
      <Card title="Password">
        {desk.me.sandbox ? <p className="sub">This is a sample account, so it has no password. Everything in the sample is deleted when you leave it, or after 14 days.</p> : <Form button="Change password" fields={[{ name: "current", label: "Current password", type: "password", wide: true }, { name: "password", label: "New password", type: "password", wide: true, hint: "At least 10 characters. Other devices are signed out." }]} onSend={(values) => tools.act({ do: "me.update", name: desk.me.name, ...values }, "Password changed")} />}
      </Card>
    </div>
  );
}
