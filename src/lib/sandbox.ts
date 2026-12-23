import "server-only";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { limit, startSession } from "./account";
import { one, query, transaction } from "./db";
import type { Area, Role, Stage } from "./desk-types";
import { findMe, openHome, Refused } from "./home";
import { findAccount } from "./session";

/** Everything below is invented. The addresses end in example.com, so no mail can ever reach anybody. */
const agencies: [string, string, string, number, number, number][] = [
  // name, city, advisor, days ago, extra agents, clients
  ["Harbor Light Homes", "Portland, ME", "mateo", 82, 4, 13], ["Cedar & Stone", "Boise, ID", "aiko", 71, 3, 9], ["Bluebonnet Realty", "Austin, TX", "amara", 58, 5, 16],
  ["Lakeshore Collective", "Madison, WI", "nina", 44, 3, 8], ["Sonora Property Group", "Tucson, AZ", "mateo", 31, 2, 6], ["Tidewater & Co.", "Norfolk, VA", "nina", 17, 2, 4], ["Granite Peak Homes", "Reno, NV", "aiko", 5, 1, 1],
];
const first = ["Hannah", "Omar", "Grace", "Diego", "Mei", "Caleb", "Nadia", "Felix", "Ruth", "Andre", "Leila", "Owen", "Tessa", "Victor", "Joy", "Samir", "Clara", "Theo", "Imani", "Pavel", "Noor", "Eric", "Lucia", "Ben"];
const last = ["Whitaker", "Aziz", "Lindqvist", "Romero", "Tanaka", "Foster", "Petrov", "Okafor", "Brandt", "Silva", "Haddad", "Mercer", "Novak", "Quinn", "Castillo", "Ito", "Dawson", "Abbott", "Kaur"];

type Seed = { name: string; side: "buyer" | "seller"; stage: Stage; area: string; budget: number; agent: number; ago: number; moved: number; note: string };
const people: Seed[] = [
  { name: "Rosa Delgado", side: "seller", stage: "contract", area: "Washington Park", budget: 985000, agent: 0, ago: 63, moved: 4, note: "Inspection went well. Buyer asked for a credit on the water heater." },
  { name: "Jonah and Mia Clarke", side: "buyer", stage: "offer", area: "Central Park", budget: 780000, agent: 1, ago: 41, moved: 1, note: "Walk-away number is $795,000. They want an answer by Friday." },
  { name: "Peter Lang", side: "seller", stage: "working", area: "Highlands", budget: 1120000, agent: 0, ago: 26, moved: 9, note: "Garage door and front door first. Photos once the counters are clear." },
  { name: "Aisha Coleman", side: "buyer", stage: "working", area: "Littleton", budget: 540000, agent: 2, ago: 33, moved: 12, note: "First home. Needs a clear picture of the monthly payment." },
  { name: "The Nguyen family", side: "buyer", stage: "working", area: "Lakewood", budget: 865000, agent: 1, ago: 19, moved: 6, note: "Four bedrooms and a short drive to work." },
  { name: "Greg Holloway", side: "seller", stage: "new", area: "Arvada", budget: 615000, agent: 3, ago: 2, moved: 2, note: "" },
  { name: "Simone Archer", side: "buyer", stage: "new", area: "RiNo", budget: 460000, agent: 2, ago: 1, moved: 1, note: "Came in from the contact form. Condo or townhouse." },
  { name: "Walter Eriksen", side: "seller", stage: "offer", area: "Park Hill", budget: 890000, agent: 3, ago: 48, moved: 3, note: "Two offers. Compare take-home, not just price." },
  { name: "Dana and Luis Ortega", side: "buyer", stage: "contract", area: "Englewood", budget: 598000, agent: 2, ago: 55, moved: 8, note: "Closing is planned for January 16." },
  { name: "Miriam Stone", side: "seller", stage: "closed", area: "Congress Park", budget: 1040000, agent: 0, ago: 88, moved: 11, note: "" },
  { name: "Kofi Mensah", side: "buyer", stage: "closed", area: "Aurora", budget: 512000, agent: 1, ago: 79, moved: 24, note: "" },
  { name: "Lena Fischer", side: "buyer", stage: "closed", area: "Golden", budget: 735000, agent: 3, ago: 85, moved: 38, note: "" },
  { name: "Bill and Jo Hartman", side: "seller", stage: "closed", area: "Wheat Ridge", budget: 569000, agent: 2, ago: 86, moved: 52, note: "" },
];
const topics = ["Brokerage or agent team", "Question about the site", "Partnership", "Something isn’t working"];
const messages = [
  "We’re a team of eleven agents. Can our clients choose their own advisor, and can we change the greeting?", "Does the renovation value change by city, or is it the national average?",
  "We run home inspections in two states and would like to talk about a pilot.", "My voice note stopped after a few seconds on an older phone.", "How do I move a client from one agent to another?",
  "Can sellers download the presentation as a PDF?", "We’d like to see the advisor in Spanish.", "Who can see the photos that my client uploads?",
];
const DAY = 86400000;
const ago = (days: number, hour = 10) => new Date(Math.min(Date.now() - 60000, new Date(Date.now() - days * DAY).setUTCHours(12 + (hour % 11), (hour * 17) % 60, 0, 0)));
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

const insert = (db: PoolClient, table: string, rows: Record<string, unknown>[]) => {
  const columns = Object.keys(rows[0]).join(", ");
  return db.query(`insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [JSON.stringify(rows)]);
};

async function build(member: string, agentMember: string | null) {
  return transaction(async (db) => {
    const sandbox_id = (await db.query("insert into sandbox default values returning id")).rows[0].id as string;
    let n = 7;
    const pick = (size: number) => {
      n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff;
      return (n >> 8) % size;
    };
    const used = new Set<string>();
    const someone = () => {
      for (;;) {
        const name = `${first[pick(first.length)]} ${last[pick(last.length)]}`;
        if (!used.has(name)) return used.add(name), name;
      }
    };
    const agencyRows: Record<string, unknown>[] = [], accounts: Record<string, unknown>[] = [], clients: Record<string, unknown>[] = [], tasks: Record<string, unknown>[] = [], log: Record<string, unknown>[] = [];
    const account = (agency_id: string | null, role: string, name: string, days: number, extra: Record<string, unknown> = {}) => {
      const id = randomUUID();
      const email = `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@example.com`;
      accounts.push({ id, sandbox_id, agency_id, role, name, email, photo: null, status: "active", seen_at: ago(pick(6), pick(11)), created_at: ago(days, pick(11)), ...extra });
      return id;
    };
    const note = (agency_id: string | null, actor: string, text: string, days: number, hour = pick(11)) => log.push({ agency_id, sandbox_id, actor, text, created_at: ago(days, hour) });

    // The agency that the visitor runs as Emma.
    const home = randomUUID();
    agencyRows.push({ id: home, sandbox_id, name: "Willow & Main Realty", city: "Denver, CO", advisor: "nina", greeting: "Welcome! I’ll keep your notes, watch the numbers, and tell Emma’s team when something changes.", status: "active", created_at: ago(89) });
    const agents = [account(home, "admin", "Emma Hart", 89, { photo: "/avatar/elena.jpg" }), account(home, "agent", "Marcus Bell", 87), account(home, "agent", "Priya Nair", 74), account(home, "agent", "Sofia Reyes", 52)];
    account(home, "agent", "Tom Becker", 1, { status: "invited", seen_at: null });
    const names = ["Emma Hart", "Marcus Bell", "Priya Nair", "Sofia Reyes"];
    const you = account(home, "user", "You", 6, { email: "you@example.com", seen_at: new Date() });
    const mine = randomUUID();
    const row = { sandbox_id, account_id: null, member_id: null, agent_member_id: null, note: "" };
    clients.push({ ...row, id: mine, agency_id: home, account_id: you, agent_id: agents[0], member_id: member, agent_member_id: agentMember, name: "You (demo home)", side: "buyer", stage: "working", area: "Central Park", budget: 1250000, note: "Loves the kitchen. Wants the furnace record before talking numbers.", created_at: ago(6), moved_at: ago(2) });
    const ids: Record<string, string> = {};
    for (const seed of people) {
      const id = (ids[seed.name] = randomUUID());
      clients.push({ ...row, id, agency_id: home, agent_id: agents[seed.agent], name: seed.name, side: seed.side, stage: seed.stage, area: seed.area, budget: seed.budget, note: seed.note, created_at: ago(seed.ago), moved_at: ago(seed.moved) });
      note(home, names[seed.agent], `added ${seed.name}`, seed.ago);
      if (seed.stage === "closed") note(home, names[seed.agent], `closed with ${seed.name}`, seed.moved);
    }
    const task = (client_id: string, owner: string, title: string, due: number | null, done: number | null = null) =>
      tasks.push({ id: randomUUID(), client_id, owner, title, due: due === null ? null : inDays(due), done_at: done === null ? null : ago(done), created_at: ago(5) });
    task(mine, "client", "Write down three things this home must do for you", null, 4);
    task(mine, "client", "Get a lender’s pre-approval letter", null, 3);
    task(mine, "client", "Compare it with two other homes", null, 1);
    task(mine, "client", "Ask the seller for the furnace service record", 0);
    task(mine, "client", "Get a quote for the kitchen counters", 2);
    task(mine, "client", "Set your walk-away number", 4);
    task(mine, "client", "Decide: make an offer, or pass", 6);
    task(mine, "agent", "Send three recent sales near Willow Creek Lane", 1);
    task(ids["Jonah and Mia Clarke"], "agent", "Get the seller’s answer to the offer", 0);
    task(ids["Rosa Delgado"], "agent", "Agree on the water heater credit", -1);
    task(ids["Peter Lang"], "agent", "Book the photographer", 2);
    task(ids["Greg Holloway"], "agent", "Call back about a first visit", 0);
    task(ids["Walter Eriksen"], "agent", "Compare both offers with the seller", 1);
    task(ids["Aisha Coleman"], "agent", "Explain the monthly payment", 3);
    task(ids["Dana and Luis Ortega"], "agent", "Order the final walk-through", 9);
    task(ids["The Nguyen family"], "agent", "Plan Saturday’s three viewings", 3);
    note(home, "Marcus Bell", "moved Jonah and Mia Clarke to Offer", 1, 9);
    note(home, "Sofia Reyes", "moved Walter Eriksen to Offer", 3);
    note(home, "Emma Hart", "moved Rosa Delgado to Under contract", 4);
    note(home, "Emma Hart", "invited Tom Becker", 1, 3);

    // The rest of the platform.
    for (const [name, city, advisor, days, extra, count] of agencies) {
      const id = randomUUID();
      agencyRows.push({ id, sandbox_id, name, city, advisor, greeting: "", status: "active", created_at: ago(days) });
      note(null, "Ada Moreau", `opened ${name}`, days);
      const staff = [someone(), ...Array.from({ length: extra }, someone)];
      const team = staff.map((person, i) => account(id, i ? "agent" : "admin", person, Math.max(0, days - i * (3 + pick(6))), days < 8 && i ? { status: "invited", seen_at: null } : {}));
      for (let i = 0; i < count; i++) {
        const person = someone();
        const since = Math.floor((pick(100) / 100) ** 1.5 * days);
        const stage = (["new", "working", "working", "offer", "contract", "closed"] as const)[since < 6 ? pick(2) : pick(6)];
        const login = pick(3) ? account(id, "user", person, since) : null;
        clients.push({ ...row, id: randomUUID(), agency_id: id, account_id: login, agent_id: team[pick(team.length)], name: person, side: pick(5) < 3 ? "buyer" : "seller", stage, area: city, budget: 320000 + pick(90) * 10000, created_at: ago(since), moved_at: ago(Math.floor(since * 0.5)) });
      }
    }
    account(null, "super", "Ada Moreau", 90);
    await insert(db, "agency", agencyRows);
    await insert(db, "account", accounts);
    await insert(db, "client", clients);
    await insert(db, "task", tasks);
    await db.query(
      `insert into desk_log (sandbox_id, agency_id, actor, text, created_at)
       select sandbox_id, agency_id, actor, text, created_at from jsonb_populate_recordset(null::desk_log, $1::jsonb) order by created_at`,
      [JSON.stringify(log)],
    );
    const line = (client_id: string, at: number, price: number, hold: string, days: number, more: Record<string, unknown> = {}) => ({ client_id, money_limit: 0, down: 20, musts: [], sent: { line: at, price, hold, at: ago(days) }, counter: null, answer: null, updated_at: ago(days), ...more });
    const others = clients.filter((client) => client.agency_id !== home && client.account_id).slice(0, 26);
    await insert(db, "client_decision", [
      { ...line(mine, 0, 0, "open", 0), money_limit: 6400, sent: null, musts: [{ text: "A kitchen we can cook in from day one", met: true }, { text: "Room for a home office", met: true }, { text: "Less than 30 minutes to work", met: true }] },
      line(ids["Jonah and Mia Clarke"], 795000, 780000, "money", 1),
      line(ids["Walter Eriksen"], 872000, 890000, "money", 2),
      line(ids["Aisha Coleman"], 512000, 540000, "money", 3),
      ...others.map((client, i) => line(client.id as string, Math.round((client.budget as number) * 0.96), client.budget as number, ["money", "money", "homes", "must", "money", "open", "homes"][i % 7], 1 + pick(20))),
    ]);
    await insert(db, "shortlist", [
      { id: randomUUID(), client_id: mine, address: "1907 Juniper Court", city: "Denver, CO 80238", price: 1145000, beds: 4, baths: 3, sqft: 2890, verdict: "maybe", created_at: ago(3) },
      { id: randomUUID(), client_id: mine, address: "560 Prairie Star Way", city: "Denver, CO 80238", price: 1310000, beds: 5, baths: 4, sqft: 3610, verdict: "maybe", created_at: ago(2) },
    ]);
    await insert(db, "inquiry", messages.map((message, i) => {
      const name = someone();
      return { id: randomUUID(), sandbox_id, name, email: `${name.toLowerCase().replace(" ", ".")}@example.com`, topic: topics[[0, 1, 2, 3, 0, 1, 1, 1][i]], message, status: i < 3 ? "new" : i < 4 ? "open" : "done", created_at: ago([0, 1, 3, 6, 11, 16, 21, 27][i]) };
    }));
    return sandbox_id;
  });
}

/** Opens the sample agency in one of its three roles, or changes the role when it is already open. */
export async function enterSandbox(area: Area) {
  const now = await findAccount();
  if (now && !now.sandbox_id) throw new Refused("You’re signed in with a real account. Sign out first to try the sample.", 409);
  let sandbox = now?.sandbox_id;
  if (!sandbox) {
    await limit("sandbox", 20);
    await query("delete from sandbox where expires_at < now()");
    const me = await findMe();
    if (me?.is_owner) {
      const emma = await one<{ id: string }>("select id from member where home_id = $1 and token_hash is null and role = 'Agent' limit 1", [me.home_id]);
      sandbox = await build(me.id, emma?.id ?? null);
    } else {
      const opened = await openHome();
      sandbox = await build(opened.me, opened.agent);
    }
  }
  const next = await one<{ id: string; role: Role }>(
    `select id, role from account where sandbox_id = $1 and role = $2 and status = 'active'
     order by agency_id is not distinct from (select agency_id from account where sandbox_id = $1 and email = 'you@example.com') desc, email = 'you@example.com' desc, created_at limit 1`,
    [sandbox, area],
  );
  if (!next) throw new Refused("The sample has changed too much. Sign out and open it again.", 409);
  if (next.id !== now?.id) await startSession(next.id, next.role);
}
