"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { advisor } from "@/lib/advisors";
import { roleName, stageName, stages, type AdminDesk, type Client, type Stage } from "@/lib/desk-types";
import { money, short } from "@/lib/money";
import { ago } from "../team-tab";
import { Columns, ORANGE, perDay, Rows, TEAL } from "./charts";
import { Glyph } from "./glyph";
import { holdText } from "./round";
import { Brief, Card, count, date, due, Empty, Face, Form, greeting, LinkBox, Pick, Pill, Search, Sheet, Status, Tile, type Alert, type Tools } from "./ui";
import { TaskRow } from "./user-pages";

type Props = { desk: AdminDesk; tools: Tools };
const WEEK = 7 * 86400000;
const since = (time: string) => Date.now() - new Date(time).getTime();
const clientHref = (id: string) => `/admin/clients?c=${id}`;
const active = (desk: AdminDesk) => desk.clients.filter((client) => client.stage !== "closed");
const feedLine = (item: AdminDesk["feed"][number]) => (item.kind === "note" ? `shared a note: ${item.text}` : item.text);
/** Without what the agent posted in the client’s file. */
const shared = (desk: AdminDesk) => desk.feed.filter((item) => !item.own);
const urgent = (desk: AdminDesk) => desk.tasks.filter((task) => !task.done_at && task.owner === "agent" && task.due && due(task.due).soon);
export const adminAlerts = (desk: AdminDesk): Alert[] =>
  urgent(desk).map((task) => ({ text: `${task.title} (${desk.clients.find((client) => client.id === task.client_id)?.name})`, href: clientHref(task.client_id) }));

export function AdminOverview({ desk, tools }: Props) {
  const open = active(desk);
  const closed = desk.clients.filter((client) => client.stage === "closed");
  const contract = desk.clients.filter((client) => client.stage === "contract");
  const recent = closed.filter((client) => since(client.moved_at) < 90 * 86400000);
  const value = (list: Client[]) => list.reduce((sum, client) => sum + client.budget, 0);
  const todo = desk.tasks.filter((task) => !task.done_at && task.owner === "agent");
  const now = urgent(desk);
  const fresh = shared(desk).filter((item) => since(item.created_at) < 86400000);
  const offers = desk.clients.filter((client) => client.stage === "offer");
  const load = desk.people.filter((person) => person.status === "active").map((person) => ({ name: person.name, value: open.filter((client) => client.agent_id === person.id).length }));
  return (
    <>
      <Brief who={desk.agency.advisor} title={`${greeting()}, ${desk.me.name.split(" ")[0]}`} actions={[["Start the morning round", "/admin/round", "round"], ["Open clients", "/admin/clients", "people"], ["See activity", "/admin/activity", "pulse"]]}>
        {open.length === 0 ? "Add your first client, and I’ll keep track of what they need from you." : <>{now.length ? <><b>{count(now.length, "task is", "tasks are")} due</b>, starting with “{now[0].title}”.</> : "Nothing is due today."} {offers.length > 0 && <>{count(offers.length, "client is", "clients are")} waiting on an offer worth {short(value(offers))} in all. </>}{fresh.length > 0 && <>Clients shared {count(fresh.length, "update")} since yesterday.</>}</>}
      </Brief>
      <div className="tiles">
        <Tile label="Active clients" value={String(open.length)} sub={`${desk.clients.filter((client) => since(client.created_at) < WEEK).length} new this week`} href="/admin/clients" />
        <Tile label="In the pipeline" value={short(value(open))} sub="Total price of active clients’ homes" />
        <Tile label="Under contract" value={String(contract.length)} sub={contract.length ? `Worth ${short(value(contract))}` : "None right now"} />
        <Tile label="Closed" value={String(recent.length)} sub={`${short(value(recent))} in the last 90 days`} />
      </div>
      <div className="three-up">
        <Card title="Needs you">
          {todo.length ? <ul className="tasks">{todo.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} act={tools.act} who={desk.clients.find((client) => client.id === task.client_id)?.name} />)}</ul> : <Empty>Nothing is waiting for you.</Empty>}
        </Card>
        <Card title="What clients shared" link={["All activity", "/admin/activity"]}><Feed desk={desk} limit={5} /></Card>
        <Card title="Active clients by agent" link={["Team", "/admin/team"]}><Rows rows={load} /></Card>
      </div>
      <Columns title="New and closed clients per week, last 12 weeks" data={perDay([desk.clients.map((client) => client.created_at), closed.map((client) => client.moved_at)], 84, 7)} series={[{ name: "New clients", color: TEAL }, { name: "Closed", color: ORANGE }]} />
    </>
  );
}

function Feed({ desk, limit }: { desk: AdminDesk; limit: number }) {
  const router = useRouter();
  const feed = shared(desk);
  if (!feed.length) return <Empty>Updates appear here once a client opens their dashboard and shares something.</Empty>;
  return (
    <ul className="lines">
      {feed.slice(0, limit).map((item) => (
        <li key={item.id}><Face name={item.author} photo={desk.me.sandbox ? { Emma: "/avatar/elena.jpg", Daniel: "/avatar/lukas.jpg" }[item.author] : null} /><button onClick={() => router.push(clientHref(item.client_id))}><b>{item.author}</b><small>{feedLine(item)}</small></button><time>{ago(item.created_at)}</time></li>
      ))}
    </ul>
  );
}

export function AdminClients({ desk, tools, open }: Props & { open: string | null }) {
  const router = useRouter();
  const [view, setView] = useState<"board" | "list">("board");
  const [find, setFind] = useState("");
  const [agent, setAgent] = useState("");
  const [side, setSide] = useState<"all" | "buyer" | "seller">("all");
  const [adding, setAdding] = useState(false);
  const [over, setOver] = useState<Stage | null>(null);
  const [moved, setMoved] = useState<Record<string, Stage>>({});
  const clients = desk.clients.map((client) => ({ ...client, stage: moved[client.id] ?? client.stage })).filter((client) => (!agent || client.agent_id === agent) && (side === "all" || client.side === side) && `${client.name} ${client.area} ${client.address ?? ""}`.toLowerCase().includes(find.toLowerCase()));
  const move = async (id: string, stage: Stage) => {
    if (desk.clients.find((client) => client.id === id)?.stage === stage) return;
    setMoved((now) => ({ ...now, [id]: stage })); // the card lands at once, and goes back if the server refuses
    await tools.act({ do: "client.move", id, stage }, `Moved to ${stageName(stage)}`);
    setMoved(({ [id]: _, ...rest }) => rest);
  };
  const name = (id: string | null) => desk.people.find((person) => person.id === id)?.name ?? "Nobody yet";
  const picked = desk.clients.find((client) => client.id === open);
  return (
    <>
      <div className="bar tools">
        <Search label="Find a client" value={find} onChange={setFind} />
        <select aria-label="Agent" value={agent} onChange={(event) => setAgent(event.target.value)}><option value="">All agents</option>{desk.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
        <Pick label="Buyers or sellers" value={side} options={[["all", "All"], ["buyer", "Buyers"], ["seller", "Sellers"]]} onChange={setSide} />
        <Pick label="View" value={view} options={[["board", "Board"], ["list", "List"]]} onChange={setView} />
        <button className="dbtn main" onClick={() => setAdding(true)}><Glyph name="plus" />Add a client</button>
      </div>
      {view === "board" ? (
        <div className="board">
          {stages.map(([stage, title]) => {
            const list = clients.filter((client) => client.stage === stage);
            return (
              <section key={stage} className={over === stage ? "over" : ""} aria-label={title}
                onDragOver={(event) => { event.preventDefault(); setOver(stage); }} onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node) && setOver(null)}
                onDrop={(event) => { event.preventDefault(); setOver(null); move(event.dataTransfer.getData("text/plain"), stage); }}>
                <h2>{title}<span>{list.length}</span></h2>
                <small>{list.length ? short(list.reduce((sum, client) => sum + client.budget, 0)) : "Empty"}</small>
                {list.map((client) => {
                  const next = desk.tasks.find((task) => task.client_id === client.id && !task.done_at && task.owner === "agent");
                  const line = desk.lines.find((item) => item.client_id === client.id);
                  const when = next && due(next.due);
                  return (
                    <button key={client.id} className="lead-card" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", client.id)} onClick={() => router.push(clientHref(client.id), { scroll: false })}>
                      <span className="lead-top"><b>{client.name}</b>{client.live && <i title="Has a dashboard" />}</span>
                      <span>{client.side === "buyer" ? "Buying" : "Selling"}{client.area && ` in ${client.area}`}</span>
                      <span className="lead-end"><strong>{short(client.budget)}</strong><Face name={name(client.agent_id)} photo={desk.people.find((person) => person.id === client.agent_id)?.photo} /></span>
                      {line?.sent && <em className="lead-line">{line.answer === "go" ? `Yes to ${short(line.counter!.price)}` : `Line at ${money(line.sent.line)}`}</em>}
                      {next && <em className={when!.late ? "late" : ""}>{next.title}{next.due && <small>{when!.late ? `Late, ${when!.text.toLowerCase()}` : when!.text}</small>}</em>}
                    </button>
                  );
                })}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="card scroll">
          <table className="list">
            <thead><tr><th>Client</th><th>Stage</th><th className="num">Price</th><th>Agent</th><th>Dashboard</th><th>Added</th></tr></thead>
            <tbody>{clients.map((client) => <tr key={client.id}><td><button className="who" onClick={() => router.push(clientHref(client.id), { scroll: false })}><Face name={client.name} /><span><b>{client.name}</b><small>{client.side === "buyer" ? "Buying" : "Selling"}{client.area && ` in ${client.area}`}</small></span></button></td><td>{stageName(client.stage)}</td><td className="num">{money(client.budget)}</td><td>{name(client.agent_id)}</td><td>{client.login ? <Status status={client.login} /> : <Pill>Not invited</Pill>}</td><td>{date(client.created_at)}</td></tr>)}</tbody>
          </table>
          {!clients.length && <Empty>No client fits these filters.</Empty>}
        </section>
      )}
      {adding && (
        <Sheet title="Add a client" onClose={() => setAdding(false)}>
          <Form button="Add client" fields={[{ name: "name", label: "Name", wide: true }, { name: "side", label: "Side", options: [["buyer", "Buying"], ["seller", "Selling"]] }, { name: "budget", label: "Price or budget ($)", type: "number", optional: true }, { name: "area", label: "Area", optional: true }, { name: "agent", label: "Agent", value: desk.me.id, options: desk.people.filter((person) => person.status !== "suspended").map((person) => [person.id, person.name]) }]}
            onSend={async (values) => (await tools.act({ do: "client.add", ...values }, "Client added")) && setAdding(false)} />
        </Sheet>
      )}
      {picked && <ClientSheet key={picked.id} client={picked} desk={desk} tools={tools} move={move} onClose={() => router.replace("/admin/clients", { scroll: false })} />}
    </>
  );
}

function ClientSheet({ client, desk, tools, move, onClose }: Props & { client: Client; move: (id: string, stage: Stage) => void; onClose: () => void }) {
  const [link, setLink] = useState<string | null | undefined>(undefined);
  const [sure, setSure] = useState(false);
  const tasks = desk.tasks.filter((task) => task.client_id === client.id);
  const feed = desk.feed.filter((item) => item.client_id === client.id);
  const line = desk.lines.find((item) => item.client_id === client.id);
  const mine = tasks.filter((task) => task.owner === "agent"), theirs = tasks.filter((task) => task.owner === "client");
  return (
    <Sheet title={client.name} side onClose={onClose}>
      <p className="sub">{client.side === "buyer" ? "Buying" : "Selling"}{client.area && ` in ${client.area}`}, {money(client.budget)}{client.address && client.live && client.address !== "Your home" ? `. Home: ${client.address}` : ""}</p>
      <div className="form">
        <label>Stage<select value={client.stage} onChange={(event) => move(client.id, event.target.value as Stage)}>{stages.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Agent<select value={client.agent_id ?? ""} onChange={(event) => tools.act({ do: "client.agent", id: client.id, agent: event.target.value }, "Agent changed")}><option value="">Nobody yet</option>{desk.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      </div>
      {line?.sent && (
        <div className="note-box">
          <p><b>{line.answer === "go" ? `They said yes to ${money(line.counter!.price)}` : `Their line is ${money(line.sent.line)}`}</b><br />{line.answer === "hold" ? `They said no to ${money(line.counter!.price)}. ` : line.counter && !line.answer ? `You sent ${money(line.counter.price)}. Waiting for their answer. ` : ""}{line.answer !== "go" && `${holdText[line.sent.hold]}.`}</p>
          {client.live && line.answer !== "go" && <Form key={line.counter?.at} button="Send this price" fields={[{ name: "price", label: "New price ($)", type: "number" }, { name: "text", label: "What you’d add", optional: true }]} onSend={(values) => tools.act({ do: "client.price", id: client.id, ...values }, `${client.name} can answer now`)} />}
        </div>
      )}
      <h3>Your tasks</h3>
      {mine.length ? <ul className="tasks">{mine.map((task) => <TaskRow key={task.id} task={task} act={tools.act} />)}</ul> : <Empty>No tasks yet.</Empty>}
      {theirs.length > 0 && <><h3>The client’s plan</h3><ul className="tasks">{theirs.map((task) => <TaskRow key={task.id} task={task} act={tools.act} />)}</ul></>}
      <Form key={tasks.length} button="Add task" fields={[{ name: "title", label: "New task", wide: true }, { name: "owner", label: "For", options: [["agent", "The agent"], ["client", "The client"]] }, { name: "due", label: "By when", type: "date", optional: true }]} onSend={(values) => tools.act({ do: "task.add", id: client.id, ...values }, "Task added")} />
      <h3>Their dashboard</h3>
      {client.live ? (
        <>
          <p className="sub">{count(client.notes, "shared note")}, {count(client.photos, "shared photo")}. Private notes stay private.</p>
          {feed.length > 0 && <ul className="lines">{feed.slice(0, 5).map((item) => <li key={item.id}><Face name={item.author} /><span><b>{item.author}</b><small>{feedLine(item)}</small></span><time>{ago(item.created_at)}</time></li>)}</ul>}
          <Form key={feed[0]?.id} button="Send" fields={[{ name: "text", label: "Message to the client and their team", type: "long", wide: true }]} onSend={(values) => tools.act({ do: "client.message", id: client.id, ...values }, "Sent. They see it on their dashboard.")} />
        </>
      ) : link !== undefined ? <LinkBox link={link} name={client.name} say={tools.say} /> : client.login === "invited" ? (
        <><p className="sub">Invited, but not signed in yet.</p><button className="dbtn" onClick={async () => { const made = await tools.act({ do: "client.invite", id: client.id }); if (made) setLink(made.link ?? null); }}>Make a new link</button></>
      ) : client.login ? <p className="sub">{client.name} has signed up, but hasn’t opened the home file yet.</p> : (
        <Form button="Invite" fields={[{ name: "email", label: "Client’s email", type: "email", wide: true, hint: "They get their own dashboard, with your advisor." }]} onSend={async (values) => { const made = await tools.act({ do: "client.invite", id: client.id, ...values }); if (made) setLink(made.link ?? null); }} />
      )}
      <h3>Private note for your agency</h3>
      <textarea className="area" aria-label="Private note" defaultValue={client.note} rows={3} maxLength={1000} onBlur={(event) => event.target.value !== client.note && tools.act({ do: "client.note", id: client.id, note: event.target.value }, "Note saved")} />
      {desk.me.role === "admin" && <button className="danger-link" onClick={() => (sure ? tools.act({ do: "client.remove", id: client.id }, "Client removed").then(onClose) : setSure(true))}>{sure ? `Yes, remove ${client.name} and their tasks` : "Remove this client"}</button>}
    </Sheet>
  );
}

export function AdminActivity({ desk }: { desk: AdminDesk }) {
  return (
    <div className="two-up">
      <Card title="What clients shared"><Feed desk={desk} limit={60} /></Card>
      <Card title="What your team did">{desk.log.length ? <ul className="lines">{desk.log.map((item) => <li key={item.id}><Face name={item.actor} photo={desk.people.find((person) => person.name === item.actor)?.photo} /><span><b>{item.actor}</b><small>{item.text}</small></span><time>{ago(item.created_at)}</time></li>)}</ul> : <Empty>Nothing yet.</Empty>}</Card>
    </div>
  );
}

export function AdminTeam({ desk, tools }: Props) {
  const [adding, setAdding] = useState(false);
  const [made, setMade] = useState<{ name: string; link: string | null } | null>(null);
  const boss = desk.me.role === "admin";
  const close = () => { setAdding(false); setMade(null); };
  return (
    <>
      <div className="bar"><p>{boss ? "Agents see the agency’s clients and tasks. Only an admin can change the team or the advisor." : "Ask your agency’s admin to add or remove people."}</p>{boss && <button className="dbtn main" onClick={() => setAdding(true)}><Glyph name="plus" />Invite an agent</button>}</div>
      <div className="cards">
        {desk.people.map((person) => {
          const clients = desk.clients.filter((client) => client.agent_id === person.id);
          return (
            <section key={person.id} className="card person">
              <div className="who"><Face name={person.name} photo={person.photo} /><span><b>{person.name}{person.id === desk.me.id && " (you)"}</b><small>{roleName[person.role]}</small></span><Status status={person.status} /></div>
              <ul className="fact-list"><li><span>Active clients</span><b>{clients.filter((client) => client.stage !== "closed").length}</b></li><li><span>Closed</span><b>{clients.filter((client) => client.stage === "closed").length}</b></li><li><span>Last seen</span><b>{person.seen_at ? ago(person.seen_at) : "Not yet"}</b></li></ul>
              {boss && person.id !== desk.me.id && (
                <div className="person-do">
                  {person.status !== "suspended" && <button className="quiet" onClick={async () => { const link = await tools.act({ do: "person.link", id: person.id }); if (link) setMade({ name: person.name, link: link.link ?? null }); }}>{person.status === "invited" ? "New invitation link" : "Password link"}</button>}
                  <button className="quiet" onClick={() => tools.act({ do: "person.access", id: person.id, on: person.status === "suspended" }, person.status === "suspended" ? `${person.name} can sign in again` : `${person.name} can’t sign in any more`)}>{person.status === "suspended" ? "Let back in" : "Suspend"}</button>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {(adding || made) && (
        <Sheet title={made ? made.name : "Invite an agent"} onClose={close}>
          {made ? <LinkBox link={made.link} name={made.name} say={tools.say} /> : <Form button="Invite" fields={[{ name: "name", label: "Name", wide: true }, { name: "email", label: "Email", type: "email", wide: true }]} onSend={async (values) => { const link = await tools.act({ do: "person.invite", ...values }); if (link) setMade({ name: values.name, link: link.link ?? null }); }} />}
        </Sheet>
      )}
    </>
  );
}

export function AdminAdvisor({ desk, tools }: Props) {
  const [who, setWho] = useState(desk.agency.advisor);
  const boss = desk.me.role === "admin";
  return (
    <div className="two-up">
      <Card title="Who welcomes your clients?">
        <div className="advisor-pick" role="group" aria-label="Advisor">{desk.offered.map((id) => <button key={id} aria-pressed={who === id} disabled={!boss} onClick={() => setWho(id)}><img src={`/avatar/${id}.jpg`} alt="" /><b>{advisor(id).name}</b><small>{advisor(id).focus}</small></button>)}</div>
        {boss ? <Form key={desk.agency.id} button="Save" fields={[{ name: "greeting", label: "Greeting on your clients’ dashboard", type: "long", value: desk.agency.greeting, optional: true, wide: true, hint: "Clients read this under their page title. Up to 220 characters." }, { name: "name", label: "Agency name", value: desk.agency.name }, { name: "city", label: "City", value: desk.agency.city, optional: true }]} onSend={(values) => tools.act({ do: "agency.update", advisor: who, ...values }, "Saved. Your clients see it now.")} /> : <p className="sub">Your agency’s admin chooses the advisor.</p>}
      </Card>
      <section className="card preview" aria-label="Preview"><span className="label">What clients see</span><img src={`/avatar/${who}.webp`} alt={advisor(who).name} /><blockquote>{desk.agency.greeting || advisor(who).line}</blockquote><p className="sub">{advisor(who).name}, AI advisor for {desk.agency.name}</p></section>
    </div>
  );
}
