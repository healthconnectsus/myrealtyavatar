"use client";

import Link from "next/link";
import { useState } from "react";
import type { AdminDesk, Client, Hold, Task } from "@/lib/desk-types";
import { money } from "@/lib/money";
import { NO_ROOM, Stage } from "../stage";
import { Glyph } from "./glyph";
import { count, due, Face, Form, isoToday, type Tools } from "./ui";

export const holdText: Record<Hold, string> = { money: "Their money sets it", homes: "Similar homes set it", must: "A must-have is missing", open: "They still have an open question" };
type Item = { key: string; client: Client; kind: "line" | "task" | "quiet"; task?: Task; title: string; why: string; draft: string };

/** Who needs the realtor today, most urgent first: a line that waits for an answer, work that is due, then clients who went quiet. */
export function roundOf(desk: AdminDesk): Item[] {
  const mine = (client: Client) => client.stage !== "closed" && (desk.me.role === "admin" || client.agent_id === desk.me.id);
  const first = (name: string) => name.split(" ")[0];
  const items: Item[] = [];
  for (const client of desk.clients.filter(mine)) {
    const line = desk.lines.find((item) => item.client_id === client.id);
    const task = desk.tasks.find((item) => item.client_id === client.id && item.owner === "agent" && !item.done_at && item.due && due(item.due).soon);
    const hello = client.live ? "Hi! " : `Hi ${first(client.name)}! `;
    if (line?.sent && !line.counter && client.live) {
      const { sent } = line, seller = client.side === "seller";
      items.push({ key: `${client.id}line`, client, kind: "line", task, title: `Their line is ${money(sent.line)}`, why: `${holdText[sent.hold]}. ${sent.price === sent.line ? "That’s the asking price." : `The asking price is ${money(Math.abs(sent.price - sent.line))} ${sent.price > sent.line ? "higher" : "lower"}.`} What does the other side say?`, draft: seller ? "This is the best offer so far." : "The seller came back with this." });
    } else if (task)
      items.push({ key: task.id, client, kind: "task", task, title: task.title, why: `${due(task.due).late ? "This was due" : "Due"} ${due(task.due).text.toLowerCase()}.${line?.sent ? ` Their line is ${money(line.sent.line)}.` : ""}${client.note ? ` ${client.note}` : ""}`, draft: `${hello}I’m on this today: ${task.title.slice(0, 1).toLowerCase()}${task.title.slice(1)}. I’ll tell you as soon as I know more.` });
    else if (Date.now() - new Date(client.moved_at).getTime() > 7 * 864e5 && !desk.tasks.some((item) => item.client_id === client.id && item.owner === "agent" && !item.done_at && item.due && item.due >= isoToday()))
      items.push({ key: `${client.id}quiet`, client, kind: "quiet", title: "Quiet for more than a week", why: `Nothing has moved since ${new Date(client.moved_at).toLocaleDateString("en-US", { month: "long", day: "numeric" })}, and no next step is planned.${client.note ? ` ${client.note}` : ""}`, draft: `${hello}How do you feel about the search this week? If something changed, tell me and I’ll adjust the plan.` });
  }
  const rank = { line: 0, task: 1, quiet: 2 };
  return items.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.task?.due ?? "").localeCompare(b.task?.due ?? ""));
}

export function Round({ desk, tools }: { desk: AdminDesk; tools: Tools }) {
  const [list] = useState(() => roundOf(desk)); // the order stays put while the realtor works through it
  const [at, setAt] = useState(0);
  const [handled, setHandled] = useState(0);
  const item = list[at];
  const next = (did: boolean) => {
    if (did) setHandled((n) => n + 1);
    setAt((n) => n + 1);
  };
  const tomorrow = () => {
    const day = new Date(Date.now() + 864e5);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  };
  if (!item)
    return (
      <section className="deal done-round">
        <div className="round-who"><Stage who={desk.agency.advisor} scene={NO_ROOM} muted /></div>
        <div><h2>{list.length ? "That’s everyone." : "Nobody is waiting for you."}</h2><p>{list.length ? `You handled ${handled} of ${count(list.length, "client")}. The rest of the day is yours.` : "No lines to answer, nothing due, and everyone has a next step."}</p><Link className="dbtn main" href="/admin/clients">Open the board</Link></div>
      </section>
    );
  const { client, task, kind } = item;
  return (
    <>
      <div className="round-dots" role="img" aria-label={`Client ${at + 1} of ${list.length}`}>{list.map((entry, i) => <i key={entry.key} className={i < at ? "past" : i === at ? "now" : ""} />)}<span>{at + 1} of {list.length}</span></div>
      <section className="deal" key={item.key}>
        <div className="round-who"><Stage who={desk.agency.advisor} scene={NO_ROOM} muted /></div>
        <div className="round-card">
          <div className="who big"><Face name={client.name} /><span><b>{client.name}</b><small>{client.side === "buyer" ? "Buying" : "Selling"}{client.area && ` in ${client.area}`}, {money(client.budget)}</small></span><Link className="quiet" href={`/admin/clients?c=${client.id}`}>Open file</Link></div>
          <h2>{item.title}</h2>
          <p>{item.why}</p>
          {kind === "line" ? (
            <Form button="Send the price, next client" fields={[{ name: "price", label: client.side === "buyer" ? "Price the seller would take ($)" : "Offer from the buyer ($)", type: "number" }, { name: "text", label: "What you’d add", value: item.draft, optional: true, wide: true }]} onSend={async (values) => (await tools.act({ do: "client.price", id: client.id, ...values }, `${client.name} can answer now`)) && next(true)} />
          ) : (
            <>
              {client.live && <Form button={task ? "Send, mark done, next" : "Send, next client"} fields={[{ name: "text", label: "Ready to send. Change what you like.", type: "long", value: item.draft, wide: true }]} onSend={async (values) => { if (!(await tools.act({ do: "client.message", id: client.id, ...values }, "Sent"))) return; if (task) await tools.act({ do: "task.done", id: task.id, done: true }); next(true); }} />}
              <div className="round-do">
                {task && <button className={`dbtn ${client.live ? "" : "main"}`} onClick={async () => (await tools.act({ do: "task.done", id: task.id, done: true }, "Done")) && next(true)}><Glyph name="check" />Done, next</button>}
                {kind === "quiet" && <button className={`dbtn ${client.live ? "" : "main"}`} onClick={async () => (await tools.act({ do: "task.add", id: client.id, owner: "agent", title: `Call ${client.name}`, due: tomorrow() }, "Call planned for tomorrow")) && next(true)}>Plan a call tomorrow</button>}
              </div>
            </>
          )}
          <button className="quiet skip-round" onClick={() => next(false)}>Not today</button>
        </div>
      </section>
    </>
  );
}
