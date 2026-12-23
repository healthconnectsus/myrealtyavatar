"use client";

import { useState } from "react";
import { advisor, advisors } from "@/lib/advisors";
import { roleName, stages, type Hold, type Inquiry, type Role, type SuperDesk } from "@/lib/desk-types";
import { ago } from "../team-tab";
import { Columns, ORANGE, perDay, Rows, TEAL } from "./charts";
import { Glyph } from "./glyph";
import { Brief, Card, count, date, Empty, Face, Form, greeting, LinkBox, Pick, Pill, Search, Sheet, Status, Tile, type Alert, type Tools } from "./ui";

type Props = { desk: SuperDesk; tools: Tools };
const WEEK = 7 * 86400000;
const recent = <T extends { created_at: string }>(list: T[]) => list.filter((item) => Date.now() - new Date(item.created_at).getTime() < WEEK).length;
const size = (bytes: number) => (bytes < 1e9 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);
const fresh = (desk: SuperDesk) => desk.inquiries.filter((item) => item.status === "new");
const waiting = (desk: SuperDesk) => desk.people.filter((person) => person.status === "invited");
export const superAlerts = (desk: SuperDesk): Alert[] => [
  ...fresh(desk).map((item) => ({ text: `${item.name} wrote: ${item.topic}`, href: "/super/inquiries" })),
  ...(waiting(desk).length ? [{ text: `${count(waiting(desk).length, "person hasn’t", "people haven’t")} signed in yet`, href: "/super/users?show=invited" }] : []),
];

function SystemFacts({ desk }: { desk: SuperDesk }) {
  const s = desk.system;
  if (!s) return <ul className="fact-list"><li><span>Mode</span><Pill kind="warn">Sample data</Pill></li><li><span>Sample closes</span><b>When you sign out</b></li><li><span>Advisors offered</span><b>{desk.offered.length} of {advisors.length}</b></li></ul>;
  return (
    <ul className="fact-list">
      <li><span>Mode</span><Pill kind="good">{s.environment === "production" ? "Online (Vercel)" : s.environment === "preview" ? "Preview (Vercel)" : "Local"}</Pill></li>
      <li><span>Database</span><b>{size(s.bytes)} of {size(s.limit)}</b></li>
      <li><span>Open demo homes</span><b>{s.homes}</b></li>
    </ul>
  );
}

export function SuperOverview({ desk }: { desk: SuperDesk }) {
  const news = fresh(desk), invited = waiting(desk);
  const on = desk.people.filter((person) => person.status === "active").length;
  const paused = desk.agencies.filter((agency) => agency.status === "paused").length;
  const top = [...desk.agencies].sort((a, b) => b.clients - a.clients)[0];
  return (
    <>
      <Brief who={desk.offered[0]} title={`${greeting()}, ${desk.me.name.split(" ")[0]}`} actions={[["Answer inquiries", "/super/inquiries", "mail"], ["Open an agency", "/super/agencies?new=1", "building"], ["See the trends", "/super/analytics", "chart"]]}>
        {news.length ? <><b>{count(news.length, "inquiry is", "inquiries are")} waiting</b>, the latest from {news[0].name}. </> : "Every inquiry has been read. "}
        {count(recent(desk.people), "person", "people")} joined this week. {top && top.clients > 0 ? <>{top.name} is the busiest agency, with {count(top.clients, "client")}.</> : "Open your first agency to get started."}
      </Brief>
      <div className="tiles">
        <Tile label="Users" value={desk.people.length.toLocaleString("en-US")} sub={`${on} active, ${invited.length} pending`} href="/super/users" />
        <Tile label="Agencies" value={String(desk.agencies.length)} sub={paused ? `${paused} paused` : "All active"} href="/super/agencies" />
        <Tile label="Inquiries" value={String(desk.inquiries.length)} sub={`${recent(desk.inquiries)} new this week`} href="/super/inquiries" />
        {desk.system ? <Tile label="Storage used" value={size(desk.system.bytes)} sub={`${desk.system.notes} notes and ${desk.system.photos} photos kept`} meter={Math.min(1, desk.system.bytes / desk.system.limit)} href="/super/system" /> : <Tile label="Clients" value={String(desk.clients.length)} sub={`${desk.clients.filter((client) => client.stage === "closed").length} closed`} />}
      </div>
      <div className="three-up">
        <Card title="Needs you"><ul className="fact-list"><li><span>New inquiries</span><b>{news.length}</b></li><li><span>Users awaiting first sign-in</span><b>{invited.length}</b></li><li><span>Paused agencies</span><b>{paused}</b></li></ul></Card>
        <Card title="Recent inquiries" link={["All inquiries", "/super/inquiries"]}>{desk.inquiries.length ? <ul className="lines">{desk.inquiries.slice(0, 3).map((item) => <li key={item.id}><span><b>{item.name}</b><small>{item.topic}</small></span><time>{ago(item.created_at)}</time></li>)}</ul> : <Empty>Messages from the contact page appear here.</Empty>}</Card>
        <Card title="System status" link={["System", "/super/system"]}><SystemFacts desk={desk} /></Card>
      </div>
      <Columns title="New users and inquiries per day, last 30 days" data={perDay([desk.people.map((person) => person.created_at), desk.inquiries.map((item) => item.created_at)], 30)} series={[{ name: "New users", color: TEAL }, { name: "Inquiries", color: ORANGE }]} />
    </>
  );
}

const holds: [Hold, string, string][] = [["money", "Their money", "The payment, or what a sale has to leave"], ["homes", "Better value nearby", "Similar homes give more for the price"], ["must", "A missing must-have", "No price would fix it"], ["open", "An open question", "Something they still need to find out"]];
export function SuperAnalytics({ desk }: { desk: SuperDesk }) {
  const [range, setRange] = useState<"30" | "90">("90");
  const days = Number(range), step = days === 30 ? 1 : 7, span = days === 30 ? 30 : 91;
  const inside = (time: string) => Date.now() - new Date(time).getTime() < span * 86400000;
  const unit = step === 1 ? "per day" : "per week";
  const added = desk.clients.filter((client) => inside(client.created_at));
  const closed = desk.clients.filter((client) => client.stage === "closed" && inside(client.moved_at));
  return (
    <>
      <div className="bar tools"><Pick label="Period" value={range} options={[["30", "Last 30 days"], ["90", "Last 13 weeks"]]} onChange={setRange} /></div>
      <div className="tiles">
        <Tile label="New users" value={String(desk.people.filter((person) => inside(person.created_at)).length)} sub="Everyone who was added" />
        <Tile label="New agencies" value={String(desk.agencies.filter((agency) => inside(agency.created_at)).length)} sub={`${desk.agencies.length} in all`} />
        <Tile label="New clients" value={String(added.length)} sub="Added by agencies" />
        <Tile label="Closed" value={String(closed.length)} sub="Clients who bought or sold" />
      </div>
      <Columns title={`New and closed clients ${unit}`} data={perDay([added.map((client) => client.created_at), closed.map((client) => client.moved_at)], span, step)} series={[{ name: "New clients", color: TEAL }, { name: "Closed", color: ORANGE }]} />
      <Card title="What holds people back"><p className="sub">{count(desk.holds.length, "client")} sent a line, the price where their answer turns from no to yes. This is what sets it, counted without names.</p>{desk.holds.length ? <Rows rows={holds.map(([id, name, hint]) => ({ name, hint, value: desk.holds.filter((hold) => hold === id).length }))} /> : <Empty>Nobody has sent a line yet.</Empty>}</Card>
      <div className="two-up">
        <Card title="Clients by agency">{desk.agencies.length ? <Rows rows={[...desk.agencies].sort((a, b) => b.clients - a.clients).slice(0, 8).map((agency) => ({ name: agency.name, value: agency.clients }))} /> : <Empty>No agencies yet.</Empty>}</Card>
        <Card title="Where clients are now"><Rows rows={stages.map(([id, name]) => ({ name, value: desk.clients.filter((client) => client.stage === id).length }))} /></Card>
      </div>
      {desk.system && days === 30 && <Columns title="Demo homes opened per day" note="Only homes that are still open are counted. Demo homes are deleted after 14 days." data={perDay([desk.system.homesByDay], 30)} series={[{ name: "Demo homes", color: TEAL }]} />}
    </>
  );
}

const inquiryName = { new: "New", open: "In progress", done: "Done" } as const;
export function SuperInquiries({ desk, tools }: Props) {
  const [show, setShow] = useState<Inquiry["status"] | "all">("all");
  const [id, setId] = useState<string | null>(null);
  const list = desk.inquiries.filter((item) => show === "all" || item.status === show);
  const picked = list.find((item) => item.id === id) ?? list[0];
  return (
    <>
      <div className="bar tools"><Pick label="Status" value={show} options={[["all", "All"], ["new", "New"], ["open", "In progress"], ["done", "Done"]]} onChange={setShow} /></div>
      {!list.length ? <section className="card"><Empty>{show === "all" ? "Messages from the contact page appear here." : "Nothing with this status."}</Empty></section> : (
        <div className="inbox card">
          <ul>{list.map((item) => <li key={item.id}><button aria-current={item.id === picked.id} onClick={() => setId(item.id)}><span><b>{item.name}</b><time>{ago(item.created_at)}</time></span><small>{item.topic}</small>{item.status === "new" && <i aria-label="New" />}</button></li>)}</ul>
          <article>
            <div className="who"><Face name={picked.name} /><span><b>{picked.name}</b><small>{picked.email}</small></span><time>{date(picked.created_at)}</time></div>
            <h2>{picked.topic}</h2>
            <p>{picked.message}</p>
            <div className="bar tools">
              <a className="dbtn main" href={`mailto:${encodeURIComponent(picked.email)}?subject=${encodeURIComponent(`Your message to MyRealtyAvatar: ${picked.topic}`)}`}><Glyph name="mail" />Answer by email</a>
              <Pick label="Status of this inquiry" value={picked.status} options={Object.entries(inquiryName) as [Inquiry["status"], string][]} onChange={(status) => { setId(picked.id); tools.act({ do: "inquiry.status", id: picked.id, status }, `Marked as ${inquiryName[status].toLowerCase()}`); }} />
            </div>
          </article>
        </div>
      )}
    </>
  );
}

export function SuperAgencies({ desk, tools, start }: Props & { start: boolean }) {
  const [adding, setAdding] = useState(start);
  const [made, setMade] = useState<{ name: string; link: string | null } | null>(null);
  return (
    <>
      <div className="bar"><p>Each agency has its own team, clients and advisor. Agencies never see each other.</p><button className="dbtn main" onClick={() => setAdding(true)}><Glyph name="plus" />Open an agency</button></div>
      <section className="card scroll">
        <table className="list">
          <thead><tr><th>Agency</th><th>Advisor</th><th className="num">Team</th><th className="num">Clients</th><th className="num">Closed</th><th>Since</th><th>Status</th><th>{" "}</th></tr></thead>
          <tbody>{desk.agencies.map((agency) => <tr key={agency.id}><td><b>{agency.name}</b><small>{agency.city}</small></td><td><span className="who"><Face name={agency.advisor} photo={`/avatar/${agency.advisor}.jpg`} />{advisor(agency.advisor).name}</span></td><td className="num">{agency.people}</td><td className="num">{agency.clients}</td><td className="num">{agency.closed}</td><td>{date(agency.created_at)}</td><td><Status status={agency.status} /></td><td><button className="quiet" onClick={() => tools.act({ do: "agency.access", id: agency.id, on: agency.status === "paused" }, agency.status === "paused" ? `${agency.name} is open again` : `${agency.name} is paused. Nobody there can sign in.`)}>{agency.status === "paused" ? "Reopen" : "Pause"}</button></td></tr>)}</tbody>
        </table>
        {!desk.agencies.length && <Empty>No agencies yet. Open the first one and invite the person who runs it.</Empty>}
      </section>
      {(adding || made) && (
        <Sheet title={made ? made.name : "Open an agency"} onClose={() => { setAdding(false); setMade(null); }}>
          {made ? <LinkBox link={made.link} name={made.name} say={tools.say} /> : <Form button="Open agency" fields={[{ name: "name", label: "Agency name", wide: true }, { name: "city", label: "City", optional: true, wide: true }, { name: "person", label: "Who runs it?" }, { name: "email", label: "Their email", type: "email" }]} onSend={async (values) => { const link = await tools.act({ do: "agency.add", ...values }); if (link) setMade({ name: values.person, link: link.link ?? null }); }} />}
        </Sheet>
      )}
    </>
  );
}

export function SuperUsers({ desk, tools, show }: Props & { show: string | null }) {
  const [find, setFind] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [status, setStatus] = useState(show === "invited" ? "invited" : "");
  const [adding, setAdding] = useState(false);
  const [made, setMade] = useState<{ name: string; link: string | null } | null>(null);
  const list = desk.people.filter((person) => (role === "all" || person.role === role) && (!status || person.status === status) && `${person.name} ${person.email} ${person.agency ?? ""}`.toLowerCase().includes(find.toLowerCase()));
  return (
    <>
      <div className="bar tools">
        <Search label="Find a person or agency" value={find} onChange={setFind} />
        <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Any status</option><option value="active">Active</option><option value="invited">Invited</option><option value="suspended">Suspended</option></select>
        <Pick label="Role" value={role} options={[["all", "All"], ["user", "Clients"], ["agent", "Agents"], ["admin", "Admins"], ["super", "Super admins"]]} onChange={setRole} />
        <button className="dbtn main" onClick={() => setAdding(true)}><Glyph name="plus" />Invite</button>
      </div>
      <section className="card scroll">
        <table className="list">
          <thead><tr><th>Person</th><th>Role</th><th>Agency</th><th>Status</th><th>Last seen</th><th>Added</th><th>{" "}</th></tr></thead>
          <tbody>{list.map((person) => <tr key={person.id}><td><span className="who"><Face name={person.name} photo={person.photo} /><span><b>{person.name}</b><small>{person.email}</small></span></span></td><td>{roleName[person.role]}</td><td>{person.agency ?? "None"}</td><td><Status status={person.status} /></td><td>{person.seen_at ? ago(person.seen_at) : "Not yet"}</td><td>{date(person.created_at)}</td>
            <td>{person.id !== desk.me.id && <span className="row-do">{person.status !== "suspended" && <button className="quiet" onClick={async () => { const link = await tools.act({ do: "person.link", id: person.id }); if (link) setMade({ name: person.name, link: link.link ?? null }); }}>{person.status === "invited" ? "New link" : "Password link"}</button>}<button className="quiet" onClick={() => tools.act({ do: "person.access", id: person.id, on: person.status === "suspended" }, person.status === "suspended" ? `${person.name} can sign in again` : `${person.name} can’t sign in any more`)}>{person.status === "suspended" ? "Let back in" : "Suspend"}</button></span>}</td></tr>)}</tbody>
        </table>
        {!list.length && <Empty>Nobody fits these filters.</Empty>}
      </section>
      {(adding || made) && (
        <Sheet title={made ? made.name : "Invite somebody"} onClose={() => { setAdding(false); setMade(null); }}>
          {made ? <LinkBox link={made.link} name={made.name} say={tools.say} /> : <Form button="Invite" fields={[{ name: "name", label: "Name", wide: true }, { name: "email", label: "Email", type: "email", wide: true }, { name: "role", label: "Role", options: [["admin", "Agency admin"], ["agent", "Agent"], ["super", "Super admin"]] }, { name: "agency", label: "Agency", options: [["", "None (super admin)"], ...desk.agencies.map((agency) => [agency.id, agency.name] as [string, string])], value: desk.agencies[0]?.id }]} onSend={async (values) => { const link = await tools.act({ do: "person.invite", ...values }); if (link) setMade({ name: values.name, link: link.link ?? null }); }} />}
        </Sheet>
      )}
    </>
  );
}

export function SuperAdvisors({ desk, tools }: Props) {
  return (
    <>
      <div className="bar"><p>Agencies choose from the advisors that are on. Turning one off doesn’t change agencies that already use it.</p></div>
      <div className="cards advisors-on">
        {advisors.map((item) => {
          const on = desk.offered.includes(item.id);
          const used = desk.agencies.filter((agency) => agency.advisor === item.id).length;
          return (
            <section key={item.id} className={`card gallery ${on ? "" : "off"}`}>
              <img src={`/avatar/${item.id}.webp`} alt="" />
              <div><span><b>{item.name}</b><small>{item.focus}</small></span><button className="toggle" role="switch" aria-checked={on} aria-label={`Offer ${item.name}`} onClick={() => tools.act({ do: "advisor.offer", advisor: item.id, on: !on }, on ? `${item.name} is off for new choices` : `${item.name} is on`)}><i /></button></div>
              <small>{used ? `Used by ${count(used, "agency", "agencies")}` : "Not used yet"}</small>
            </section>
          );
        })}
      </div>
    </>
  );
}

export function SuperSystem({ desk }: { desk: SuperDesk }) {
  const s = desk.system;
  return (
    <div className="two-up">
      <Card title="Status">
        <SystemFacts desk={desk} />
        {s && <ul className="fact-list"><li><span>Samples open now</span><b>{s.samples}</b></li><li><span>Recorded notes and photos</span><b>{s.notes + s.photos}</b></li><li><span>Database version</span><b>{s.migrations}</b></li><li><span>Site version</span><b>{s.commit || "Not deployed"}</b></li><li><span>Daily clean-up</span><b>9:00 UTC</b></li></ul>}
        {!s && <p className="sub">On your real account this page shows the database, open demo homes and the site version.</p>}
      </Card>
      <Card title="What changed on the platform">{desk.log.length ? <ul className="lines">{desk.log.slice(0, 30).map((item) => <li key={item.id}><Face name={item.actor} /><span><b>{item.actor}</b><small>{item.text}{item.agency && ` (${item.agency})`}</small></span><time>{ago(item.created_at)}</time></li>)}</ul> : <Empty>Nothing yet.</Empty>}</Card>
    </div>
  );
}
