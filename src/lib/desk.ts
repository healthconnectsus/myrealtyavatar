import "server-only";
import { randomBytes } from "node:crypto";
import { emailOk, confirmPassword, hashPassword, inviteLink } from "./account";
import { advisors } from "./advisors";
import { one, query, transaction } from "./db";
import { areaOf, roleName, stageName, stages, type AdminDesk, type Agency, type Area, type Client, type Decision, type Desk, type Hold, type Inquiry, type Listing, type Log, type Me, type Person, type Role, type Stage, type SuperDesk, type Task, type UserDesk } from "./desk-types";
import { limitInvites, sendInvitation } from "./mail";
import { addEvent, Refused, text, uuid } from "./home";
import { findAccount, hashKey, sessionHash, type Account } from "./session";
import type { AdvisorId, Event, Property, Work } from "./types";

export async function requireAccount(area?: Area) {
  const account = await findAccount();
  if (!account) throw new Refused("You’re signed out. Sign in again.", 401);
  if (area && areaOf(account.role) !== area) throw new Refused("Your account can’t open this page.", 403);
  return account;
}

const meOf = (a: Account): Me => ({ id: a.id, name: a.name, email: a.email, photo: a.photo, role: a.role, sandbox: !!a.sandbox_id });
const AGENCY = "id, name, city, advisor, greeting, status, created_at";
const PERSON = "a.id, a.agency_id, g.name as agency, a.role, a.name, a.email, a.photo, a.status, a.seen_at, a.created_at";
const TASK = "t.id, t.client_id, t.owner, t.title, t.due::text as due, t.done_at";

async function offered(sandbox: string | null) {
  const off = (await query<{ advisor: string }>("select advisor from advisor_offer where sandbox_id is not distinct from $1 and not offered", [sandbox])).map((row) => row.advisor);
  return advisors.map((item) => item.id).filter((id) => !off.includes(id));
}

export async function readDesk(area: Area): Promise<Desk> {
  const account = await requireAccount(area);
  return area === "user" ? readUser(account) : area === "admin" ? readAdmin(account) : readSuper(account);
}

/** A client's own file. A client who never opened it gets an empty home, kept for as long as the account is. */
async function clientOf(account: Account) {
  let client = await one<{ id: string; agency_id: string | null; agent_id: string | null; member_id: string | null; side: string; budget: number }>("select id, agency_id, agent_id, member_id, side, budget from client where account_id = $1", [account.id]);
  if (!client)
    client = await one("insert into client (sandbox_id, agency_id, account_id, name) values ($1, $2, $3, $4) returning id, agency_id, agent_id, member_id, side, budget", [account.sandbox_id, account.agency_id, account.id, account.name]);
  if (!client!.member_id) {
    const key = () => randomBytes(24).toString("base64url");
    client!.member_id = await transaction(async (db) => {
      // Two tabs can ask at once: the row is locked, and the second one finds the home already there.
      const now = (await db.query("select member_id from client where id = $1 for update", [client!.id])).rows[0];
      if (now.member_id) return now.member_id as string;
      const home = (
        await db.query(
          `insert into home (invite_token, deck_token, mode, address, city, price, beds, baths, sqft, expires_at)
           values ($1, $2, $3, 'Your home', 'Add the address', $4, 3, 2, 1800, now() + interval '20 years') returning id`,
          [key(), key(), client!.side, client!.budget || 500000],
        )
      ).rows[0].id;
      const member = (await db.query("insert into member (home_id, name, token_hash, is_owner) values ($1, $2, $3, true) returning id", [home, account.name, hashKey(key())])).rows[0].id as string;
      await db.query("update client set member_id = $2 where id = $1", [client!.id, member]);
      return member;
    });
  }
  return client!;
}

async function readUser(account: Account): Promise<UserDesk> {
  const client = await clientOf(account);
  const [agency, agent, tasks, listings, decision, home, events] = await Promise.all([
    client.agency_id ? one<Agency>(`select ${AGENCY} from agency where id = $1`, [client.agency_id]) : undefined,
    client.agent_id ? one<{ name: string; email: string; photo: string | null }>("select name, email, photo from account where id = $1", [client.agent_id]) : undefined,
    query<Task>(`select ${TASK} from task t where t.client_id = $1 and t.owner = 'client' order by t.done_at nulls last, t.due nulls last, t.created_at`, [client.id]),
    query<Listing>("select id, address, city, price, beds, baths::float8 as baths, sqft, verdict from shortlist where client_id = $1 order by created_at", [client.id]),
    one<Decision & { side: string }>(`select side, money_limit as "limit", down, musts, sent, counter, answer from client_decision where client_id = $1`, [client.id]),
    one<Property & { works: Work[]; seen: string; notes: number; photos: number; people: number; published: boolean }>(
      `select h.mode, h.address, h.city, h.price, h.beds, h.baths::float8 as baths, h.sqft, h.payoff, h.is_sample, h.works, h.deck_published as published, m.seen_event as seen,
              (select count(*)::int from note where home_id = h.id and (shared or member_id = m.id)) as notes,
              (select count(*)::int from photo where home_id = h.id and (shared or member_id = m.id)) as photos,
              (select count(*)::int from member where home_id = h.id) as people
       from member m join home h on h.id = m.home_id where m.id = $1`,
      [client.member_id],
    ),
    query<Event>(
      `select e.id::int as id, m.name as author, e.member_id = $1 as mine, e.kind, e.text, e.ref, e.created_at
       from event e join member m on m.id = e.member_id where e.home_id = (select home_id from member where id = $1) order by e.id desc limit 20`,
      [client.member_id],
    ),
  ]);
  if (!home) throw new Refused("Your home file was deleted. Reload the page to start a new one.", 409);
  const { works, seen, notes, photos, people, published, ...property } = home;
  return { area: "user", me: meOf(account), agency: agency ?? null, agent: agent ?? null, tasks, listings, // A payment limit means nothing once the client switches from buying to selling, so the line starts over.
    decision: decision && (decision.side === "seller") === (property.mode === "seller") ? decision : { limit: 0, down: 20, musts: [], sent: null, counter: null, answer: null }, home: { property, placeholder: property.is_sample && !account.sandbox_id, works, events, seen: Number(seen), notes, photos, people, published } };
}

const LOG = "select l.id::int as id, l.actor, l.text, g.name as agency, l.created_at from desk_log l left join agency g on g.id = l.agency_id";

async function readAdmin(account: Account): Promise<AdminDesk> {
  const id = account.agency_id;
  const [agency, people, clients, tasks, log, lines, feed, open] = await Promise.all([
    one<Agency>(`select ${AGENCY} from agency where id = $1`, [id]),
    query<Person>(`select ${PERSON} from account a join agency g on g.id = a.agency_id where a.agency_id = $1 and a.role <> 'user' order by a.role, a.created_at`, [id]),
    query<Client>(
      `select c.id, c.agent_id, c.account_id, a.status as login, c.name, coalesce(h.mode, c.side) as side, c.stage, c.area, coalesce(h.price, c.budget) as budget, c.note, c.created_at, c.moved_at,
              m.id is not null as live, h.address,
              (select count(*)::int from note where home_id = h.id and shared) as notes, (select count(*)::int from photo where home_id = h.id and shared) as photos
       from client c left join account a on a.id = c.account_id left join member m on m.id = c.member_id left join home h on h.id = m.home_id
       where c.agency_id = $1 order by c.moved_at desc`,
      [id],
    ),
    query<Task>(`select ${TASK} from task t join client c on c.id = t.client_id where c.agency_id = $1 order by t.done_at nulls first, t.due nulls last`, [id]),
    query<Log>(`${LOG} where l.agency_id = $1 order by l.id desc limit 40`, [id]),
    query<AdminDesk["lines"][number]>("select d.client_id, d.sent, d.counter, d.answer from client_decision d join client c on c.id = d.client_id where c.agency_id = $1 and d.sent is not null", [id]),
    // Only what a client shared: private notes and photos never make an event.
    query<AdminDesk["feed"][number]>(
      `select e.id::int as id, c.id as client_id, n.name as author, e.member_id is not distinct from c.agent_member_id as own, e.kind, e.text, e.created_at
       from client c join member m on m.id = c.member_id join event e on e.home_id = m.home_id join member n on n.id = e.member_id
       where c.agency_id = $1 order by e.id desc limit 60`,
      [id],
    ),
    offered(account.sandbox_id),
  ]);
  return { area: "admin", me: meOf(account), agency: agency!, people, clients, tasks, log, lines, feed, offered: open };
}

async function readSuper(account: Account): Promise<SuperDesk> {
  const s = [account.sandbox_id];
  const [agencies, people, inquiries, log, clients, holds, open] = await Promise.all([
    query<SuperDesk["agencies"][number]>(
      `select ${AGENCY.split(", ").map((name) => `g.${name}`).join(", ")},
              (select count(*)::int from account where agency_id = g.id and role <> 'user') as people,
              (select count(*)::int from client where agency_id = g.id) as clients, (select count(*)::int from client where agency_id = g.id and stage = 'closed') as closed
       from agency g where g.sandbox_id is not distinct from $1 order by g.created_at desc`,
      s,
    ),
    query<Person>(`select ${PERSON} from account a left join agency g on g.id = a.agency_id where a.sandbox_id is not distinct from $1 order by a.created_at desc limit 1000`, s),
    query<Inquiry>("select id, name, email, topic, message, status, created_at from inquiry where sandbox_id is not distinct from $1 order by created_at desc limit 300", s),
    query<Log>(`${LOG} where l.sandbox_id is not distinct from $1 order by l.id desc limit 60`, s),
    query<SuperDesk["clients"][number]>("select created_at, stage, moved_at from client where agency_id is not null and sandbox_id is not distinct from $1", s),
    query<{ hold: Hold }>("select d.sent->>'hold' as hold from client_decision d join client c on c.id = d.client_id where d.sent is not null and c.sandbox_id is not distinct from $1", s),
    offered(account.sandbox_id),
  ]);
  return { area: "super", me: meOf(account), agencies, people, inquiries, log, clients, holds: holds.map((row) => row.hold), offered: open, system: account.sandbox_id ? null : await readSystem() };
}

async function readSystem(): Promise<SuperDesk["system"]> {
  const row = await one<{ bytes: number; homes: number; notes: number; photos: number; samples: number; migrations: number }>(
    `select pg_database_size(current_database())::float8 as bytes, (select count(*)::int from home where expires_at > now()) as homes,
            (select count(*)::int from note where sample_url is null) as notes, (select count(*)::int from photo where sample_url is null) as photos,
            (select count(*)::int from sandbox where expires_at > now()) as samples, (select count(*)::int from schema_migration) as migrations`,
  );
  const days = await query<{ created_at: string }>("select created_at from home where created_at > now() - interval '30 days'");
  return { ...row!, limit: 800e6, environment: process.env.VERCEL_ENV ?? "local", commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7), homesByDay: days.map((day) => day.created_at) };
}

type Body = Record<string, unknown>;
const oneOf = <T extends string>(value: unknown, list: readonly T[], name: string) => {
  if (!list.includes(value as T)) throw new Refused(`Check the ${name}.`);
  return value as T;
};
const whole = (value: unknown, min: number, max: number, name: string) => {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number < min || number > max) throw new Refused(`Check the ${name}.`);
  return number;
};
const day = (value: unknown) => {
  if (!value) return null;
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\d$/.test(value) || Number.isNaN(Date.parse(value))) throw new Refused("Check the date.");
  return value;
};
const need = (value: string, message: string) => {
  if (!value) throw new Refused(message);
  return value;
};

/** Every change on a dashboard. Each one checks for itself that the row belongs to the person's own agency or platform. */
export async function act(account: Account, body: Body): Promise<unknown> {
  const what = String(body.do ?? "");
  const id = () => uuid(String(body.id ?? ""));
  const log = async (line: string, agency = account.agency_id) => {
    await query("insert into desk_log (sandbox_id, agency_id, actor, text) values ($1, $2, $3, $4)", [account.sandbox_id, agency, account.name, line]);
    // A sample keeps its newest lines only, so that nobody can fill the database with them. The real log stays whole.
    if (account.sandbox_id) await query("delete from desk_log where sandbox_id = $1 and id <= (select id from desk_log where sandbox_id = $1 order by id desc offset 500 limit 1)", [account.sandbox_id]);
  };
  /** A sample has far less room than a real agency or the platform. */
  const room = async (table: "account" | "client" | "agency", real: number, sample: number) => {
    const [column, value] = account.sandbox_id ? ["sandbox_id", account.sandbox_id] : table !== "agency" && account.agency_id ? ["agency_id", account.agency_id] : [];
    const row = await one<{ n: number }>(`select count(*)::int as n from ${table} where ${column ? `${column} = $1` : "sandbox_id is null"}`, column ? [value] : []);
    if (row!.n >= (account.sandbox_id ? sample : real)) throw new Refused(account.sandbox_id ? "This sample is full." : "You’ve reached the most this can hold. Write to us if you need more.", 409);
  };
  const allow = (...roles: Role[]) => {
    if (!roles.includes(account.role)) throw new Refused("Your account can’t do this.", 403);
  };
  const staff = () => allow("agent", "admin");
  const missing = () => new Refused("This was removed in the meantime. Refresh the page.", 404);

  /** Makes a new invitation link and emails it. The person who invites sees the link too, in case the email doesn't arrive. */
  const sendLink = async (person: string) => {
    if (account.sandbox_id) return { link: null };
    const to = await one<{ name: string; email: string; role: Role; agency: string | null }>("select a.name, a.email, a.role, g.name as agency from account a left join agency g on g.id = a.agency_id where a.id = $1", [person]);
    const link = await inviteLink(person);
    if (!to?.email) return { link };
    const mailed = await sendInvitation({
      to: to.email, name: to.name, from: account, path: link,
      ...(to.role === "user"
        ? { asks: `invited you to your home dashboard${to.agency ? ` with ${to.agency}` : ""}`, gets: "It shows your home’s numbers, what similar homes sell for, and the steps to a decision. Choose a password to open it.", button: "Open my dashboard" }
        : { asks: `invited you to join ${to.agency ?? "MyRealtyAvatar"} as ${roleName[to.role].toLowerCase()}`, gets: "Choose a password and you’re on the team.", button: "Join the team" }),
    });
    return { link, mailed };
  };
  /** Creates somebody who still has to choose a password. In the sample no link is made, because nobody can sign in there. */
  const invite = async (role: Role, agency: string | null, name: string, email: string) => {
    need(name, "Add a name.");
    await room("account", account.agency_id ? 2000 : 50_000, 150);
    if (!emailOk(email)) throw new Refused("Check the email address.");
    if (await one("select 1 as x from account where lower(email) = lower($1) and sandbox_id is not distinct from $2", [email, account.sandbox_id])) throw new Refused("There is already an account with this email.", 409);
    if (!account.sandbox_id) await limitInvites(account.id, email);
    const made = await one<{ id: string }>("insert into account (sandbox_id, agency_id, role, name, email) values ($1, $2, $3, $4, $5) returning id", [account.sandbox_id, agency, role, name, email]);
    return { id: made!.id };
  };

  if (what === "me.update") {
    const name = need(text(body.name, 60), "Add your name.");
    await query("update account set name = $2 where id = $1", [account.id, name]);
    if (account.member_id && !account.sandbox_id) await query("update member set name = $2 where id = $1", [account.member_id, text(name, 40)]);
    if (body.password) {
      if (account.sandbox_id) throw new Refused("The sample account has no password.");
      await confirmPassword(account.id, body.current);
      await query("update account set pass_hash = $2 where id = $1", [account.id, await hashPassword(body.password)]);
      await query("delete from session where account_id = $1 and token_hash <> $2", [account.id, await sessionHash()]);
    }
    return;
  }

  // Tasks: a client sees and ticks their own, the agency sees all of its clients'.
  if (what.startsWith("task.")) {
    allow("user", "agent", "admin");
    const mine = account.role === "user" ? "c.account_id = $1 and t.owner = 'client'" : "c.agency_id = $1";
    const scope = account.role === "user" ? account.id : account.agency_id;
    if (what === "task.add") {
      const title = need(text(body.title, 140), "Write down what has to be done.");
      const client = account.role === "user" ? (await clientOf(account)).id : (await one<{ id: string }>("select id from client where id = $1 and agency_id = $2", [id(), scope]))?.id;
      if (!client) throw missing();
      const owner = account.role === "user" ? "client" : oneOf(body.owner, ["client", "agent"] as const, "owner");
      const count = await one<{ n: number }>("select count(*)::int as n from task where client_id = $1", [client]);
      if (count!.n >= 60) throw new Refused("That’s 60 steps already. Remove one first.");
      return query("insert into task (client_id, owner, title, due) values ($1, $2, $3, $4)", [client, owner, title, day(body.due)]);
    }
    if (what === "task.done") {
      const rows = await query(`update task t set done_at = case when $3 then coalesce(t.done_at, now()) end from client c where c.id = t.client_id and ${mine} and t.id = $2 returning t.id`, [scope, id(), body.done === true]);
      if (!rows.length) throw missing();
      return;
    }
    if (what === "task.remove") return query(`delete from task t using client c where c.id = t.client_id and ${mine} and t.id = $2`, [scope, id()]);
  }

  // The client's line: they set it, send it to the agency, and answer when a new price comes back.
  const usd = (value: number) => `$${value.toLocaleString("en-US")}`;
  const agentTask = (client: string, title: string) => query("insert into task (client_id, owner, title, due) values ($1, 'agent', $2, current_date)", [client, title]);
  if (what.startsWith("decision.") && account.role === "user") {
    const client = await clientOf(account);
    const seller = (await one<{ mode: string }>("select h.mode from home h join member m on m.home_id = h.id where m.id = $1", [client.member_id]))?.mode === "seller";
    const home = (await one<{ home_id: string }>("select home_id from member where id = $1", [client.member_id]))!.home_id;
    if (what === "decision.save") {
      const musts = (Array.isArray(body.musts) ? body.musts : []).slice(0, 8).map((must) => ({ text: text(must?.text, 90), met: typeof must?.met === "boolean" ? must.met : null })).filter((must) => must.text);
      return query(
        `insert into client_decision (client_id, money_limit, down, musts, side) values ($1, $2, $3, $4, $5)
         on conflict (client_id) do update set money_limit = excluded.money_limit, down = excluded.down, musts = excluded.musts, side = excluded.side, updated_at = now(),
           sent = case when client_decision.side = excluded.side then client_decision.sent end, counter = case when client_decision.side = excluded.side then client_decision.counter end, answer = case when client_decision.side = excluded.side then client_decision.answer end`,
        [client.id, whole(body.limit, 0, 999_999_999, "amount"), whole(body.down, 0, 100, "down payment"), JSON.stringify(musts), seller ? "seller" : "buyer"],
      );
    }
    if (what === "decision.send") {
      if (!client.agency_id) throw new Refused("You don’t have an agent here yet.", 409);
      const sent = { line: whole(body.line, 1, 999_999_999, "price"), price: whole(body.price, 1, 999_999_999, "price"), hold: oneOf(body.hold, ["money", "homes", "must", "open"] as const, "reason"), at: new Date().toISOString() };
      const rows = await query("update client_decision set sent = $2, counter = null, answer = null where client_id = $1 returning client_id", [client.id, JSON.stringify(sent)]);
      if (!rows.length) throw new Refused("Set your line first.");
      await agentTask(client.id, seller ? `Find a buyer at ${usd(sent.line)} or more` : `Ask the seller for ${usd(sent.line)}`);
      return addEvent(home, client.member_id!, "value", `sent their line: ${usd(sent.line)} or ${seller ? "more" : "less"}`);
    }
    if (what === "decision.answer") {
      const go = body.go === true;
      const row = await one<{ counter: { price: number } }>("update client_decision set answer = $2 where client_id = $1 and counter is not null and answer is null returning counter", [client.id, go ? "go" : "hold"]);
      if (!row) throw new Refused("There’s no new price to answer.", 409);
      const price = usd(row.counter.price);
      if (go) await query("update client set stage = 'offer', moved_at = now() where id = $1 and stage in ('new', 'working')", [client.id]);
      await agentTask(client.id, go ? (seller ? `Accept the offer at ${price}` : `Write the offer at ${price}`) : `Go back with the line: they said no to ${price}`);
      return addEvent(home, client.member_id!, "value", go ? `said yes to ${price}` : `said no to ${price}`);
    }
  }

  if (what.startsWith("listing.")) {
    allow("user");
    const client = (await clientOf(account)).id;
    if (what === "listing.add") {
      const count = await one<{ n: number }>("select count(*)::int as n from shortlist where client_id = $1", [client]);
      if (count!.n >= 8) throw new Refused("You can compare up to eight homes. Remove one first.");
      const baths = Math.round(Number(body.baths) * 2) / 2;
      if (!(baths >= 0 && baths <= 99)) throw new Refused("Check the baths.");
      return query("insert into shortlist (client_id, address, city, price, beds, baths, sqft) values ($1, $2, $3, $4, $5, $6, $7)", [
        client, need(text(body.address, 80), "Add the address."), text(body.city, 80), whole(body.price, 1, 999_999_999, "price"), whole(body.beds, 0, 99, "bedrooms"), baths, whole(body.sqft, 1, 999_999, "square feet"),
      ]);
    }
    if (what === "listing.verdict") return query("update shortlist set verdict = $3 where id = $1 and client_id = $2", [id(), client, oneOf(body.verdict, ["maybe", "yes", "no"] as const, "answer")]);
    if (what === "listing.remove") return query("delete from shortlist where id = $1 and client_id = $2", [id(), client]);
  }

  if (what.startsWith("client.")) {
    staff();
    const agentOk = async (value: unknown) => {
      if (!value) return null;
      const agent = await one<{ id: string }>("select id from account where id = $1 and agency_id = $2 and role in ('agent', 'admin')", [uuid(String(value)), account.agency_id]);
      if (!agent) throw new Refused("Pick somebody from your team.");
      return agent.id;
    };
    if (what === "client.add") {
      const name = need(text(body.name, 60), "Add the client’s name.");
      await room("client", 5000, 200);
      const made = await one("insert into client (sandbox_id, agency_id, agent_id, name, side, area, budget) values ($1, $2, $3, $4, $5, $6, $7) returning id", [
        account.sandbox_id, account.agency_id, (await agentOk(body.agent)) ?? account.id, name, oneOf(body.side, ["buyer", "seller"] as const, "side"), text(body.area, 60), whole(body.budget || 0, 0, 999_999_999, "price"),
      ]);
      await log(`added ${name}`);
      return made;
    }
    const client = await one<{ id: string; name: string; stage: Stage; account_id: string | null; member_id: string | null; agent_member_id: string | null }>("select id, name, stage, account_id, member_id, agent_member_id from client where id = $1 and agency_id = $2", [id(), account.agency_id]);
    if (!client) throw missing();
    if (what === "client.move") {
      const stage = oneOf(body.stage, stages.map(([name]) => name), "stage");
      if (stage === client.stage) return;
      await query("update client set stage = $2, moved_at = now() where id = $1", [client.id, stage]);
      return log(`moved ${client.name} to ${stageName(stage)}`);
    }
    if (what === "client.agent") return query("update client set agent_id = $2 where id = $1", [client.id, await agentOk(body.agent)]);
    if (what === "client.note") return query("update client set note = $2 where id = $1", [client.id, text(body.note, 1000)]);
    if (what === "client.remove") {
      allow("admin");
      await query("delete from client where id = $1", [client.id]);
      return log(`removed ${client.name}`);
    }
    if (what === "client.invite") {
      if (client.account_id) {
        const login = await one<{ status: string; email: string }>("select status, email from account where id = $1", [client.account_id]);
        if (login?.status !== "invited") throw new Refused(`${client.name} already has a dashboard.`, 409);
        if (!account.sandbox_id) await limitInvites(account.id, login.email);
        await log(`invited ${client.name} again`);
        return sendLink(client.account_id);
      }
      const made = await invite("user", account.agency_id, client.name, text(body.email, 120));
      await query("update client set account_id = $2 where id = $1", [client.id, made.id]);
      await log(`invited ${client.name} to their dashboard`);
      return sendLink(made.id);
    }
    if (what === "client.price") {
      const price = whole(body.price, 1, 999_999_999, "price");
      const row = await one("update client_decision set counter = $2, answer = null where client_id = $1 and sent is not null returning client_id", [client.id, JSON.stringify({ price, text: text(body.text, 300), at: new Date().toISOString() })]);
      if (!row) throw new Refused(`${client.name} hasn’t sent a line yet.`, 409);
      await query("update task set done_at = now() where client_id = $1 and owner = 'agent' and done_at is null and (title like 'Ask the seller for $%' or title like 'Find a buyer at $%' or title like 'Go back with the line:%')", [client.id]);
      return log(`sent ${client.name} a new price: ${usd(price)}`);
    }
    if (what === "client.message") {
      const message = need(text(body.text, 500), "Write a message first.");
      const home = client.member_id && (await one<{ home_id: string }>("select home_id from member where id = $1", [client.member_id]));
      if (!home) throw new Refused(`${client.name} hasn’t opened their dashboard yet.`, 409);
      let from = client.agent_member_id;
      if (!from) {
        from = (await one<{ id: string }>("insert into member (home_id, name, role, token_hash) values ($1, $2, 'Agent', $3) returning id", [home.home_id, text(account.name, 40), hashKey(randomBytes(24).toString("hex"))]))!.id;
        await query("update client set agent_member_id = $2 where id = $1", [client.id, from]);
      }
      return addEvent(home.home_id, from, "message", message);
    }
  }

  if (what === "agency.update") {
    allow("admin");
    const advisor = oneOf(body.advisor, await offered(account.sandbox_id), "advisor");
    await query("update agency set name = $2, city = $3, advisor = $4, greeting = $5 where id = $1", [account.agency_id, need(text(body.name, 80), "Add the agency’s name."), text(body.city, 80), advisor, text(body.greeting, 220)]);
    return log("updated the agency’s settings");
  }

  if (what.startsWith("person.")) {
    allow("admin", "super");
    if (what === "person.invite") {
      const role = account.role === "super" ? oneOf(body.role, ["admin", "agent", "super"] as const, "role") : "agent";
      let agency = account.agency_id;
      if (account.role === "super")
        agency = role === "super" ? null : ((await one<{ id: string }>("select id from agency where id = $1 and sandbox_id is not distinct from $2", [uuid(String(body.agency ?? "")), account.sandbox_id]))?.id ?? null);
      if (role !== "super" && !agency) throw new Refused("Pick an agency.");
      const name = text(body.name, 60);
      const made = await invite(role, agency, name, text(body.email, 120));
      await log(`invited ${name} as ${roleName[role].toLowerCase()}`, agency);
      return sendLink(made.id);
    }
    // A password link opens the account it is for, so an admin only makes one for agents, never for another admin.
    const person = await one<{ id: string; name: string; email: string; status: string; agency_id: string | null }>(
      account.role === "super" ? "select id, name, email, status, agency_id from account where id = $1 and sandbox_id is not distinct from $2" : "select id, name, email, status, agency_id from account where id = $1 and agency_id = $2 and role = 'agent'",
      [id(), account.role === "super" ? account.sandbox_id : account.agency_id],
    );
    if (!person) throw missing();
    if (person.id === account.id) throw new Refused("You can’t change your own access.");
    if (what === "person.link") {
      if (person.status === "suspended") throw new Refused("Let this person back in first.");
      if (person.status === "invited") {
        if (!account.sandbox_id) await limitInvites(account.id, person.email);
        await log(`invited ${person.name} again`, person.agency_id);
        return sendLink(person.id);
      }
      await log(`made a password link for ${person.name}`, person.agency_id);
      return { link: account.sandbox_id ? null : await inviteLink(person.id) };
    }
    if (what === "person.access") {
      const on = body.on === true;
      // Somebody who never chose a password goes back to being invited.
      await query("update account set status = case when not $2 then 'suspended' when pass_hash is null and sandbox_id is null then 'invited' else 'active' end where id = $1", [person.id, on]);
      if (!on) await query("delete from session where account_id = $1", [person.id]);
      return log(`${on ? "let" : "suspended"} ${person.name}${on ? " back in" : ""}`, person.agency_id);
    }
  }

  if (what === "agency.add") {
    allow("super");
    const name = need(text(body.name, 80), "Add the agency’s name.");
    const person = need(text(body.person, 60), "Add the person who will run it.");
    const email = text(body.email, 120);
    if (!emailOk(email)) throw new Refused("Check the email address.");
    await room("agency", 5000, 30);
    const agency = await one<{ id: string }>("insert into agency (sandbox_id, name, city) values ($1, $2, $3) returning id", [account.sandbox_id, name, text(body.city, 80)]);
    try {
      const made = await invite("admin", agency!.id, person, email);
      await log(`opened ${name}`, null);
      return await sendLink(made.id);
    } catch (error) {
      await query("delete from agency where id = $1", [agency!.id]);
      throw error;
    }
  }
  if (what === "agency.access") {
    allow("super");
    const row = await one<{ name: string }>("update agency set status = $3 where id = $1 and sandbox_id is not distinct from $2 returning name", [id(), account.sandbox_id, body.on === true ? "active" : "paused"]);
    if (!row) throw missing();
    return log(`${body.on === true ? "reopened" : "paused"} ${row.name}`, null);
  }
  if (what === "inquiry.status") {
    allow("super");
    return query("update inquiry set status = $3 where id = $1 and sandbox_id is not distinct from $2", [id(), account.sandbox_id, oneOf(body.status, ["new", "open", "done"] as const, "status")]);
  }
  if (what === "advisor.offer") {
    allow("super");
    const advisor = oneOf(body.advisor, advisors.map((item) => item.id), "advisor") as AdvisorId;
    const on = body.on === true;
    if (!on && (await offered(account.sandbox_id)).filter((item) => item !== advisor).length === 0) throw new Refused("Keep at least one advisor on.");
    await query("insert into advisor_offer (sandbox_id, advisor, offered) values ($1, $2, $3) on conflict (sandbox_id, advisor) do update set offered = excluded.offered", [account.sandbox_id, advisor, on]);
    return log(`${on ? "offered" : "stopped offering"} ${advisors.find((item) => item.id === advisor)!.name}`, null);
  }
  throw new Refused("This can’t be done here.", 404);
}
