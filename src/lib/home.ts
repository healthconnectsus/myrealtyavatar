import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { one, query, transaction } from "./db";
import { findAccount } from "./session";
import { limit, visitor } from "./guard";
import { Refused } from "./refused";
import type { Deck, Event, HomeState, Member, Note, Photo, Work } from "./types";

const COOKIE = "mra_key";
const DAYS = 14;
/** The role of somebody the owner took off the team. What they shared stays; their key no longer works. */
export const REMOVED = "Removed";
/** The most people one home can have. */
export const PEOPLE = 14;
const token = () => randomBytes(24).toString("base64url");
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

export { Refused };

/** Runs a route and turns a refusal into a short JSON answer. */
export async function route(run: () => Promise<unknown>) {
  try {
    const result = await run();
    return result instanceof Response ? result : Response.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status });
    console.error(error);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
  }
}

/** Changes are only accepted from our own pages, and no faster than people make them. */
export async function ownPage() {
  const list = await headers();
  const origin = list.get("origin") ?? "";
  if (!URL.canParse(origin) || new URL(origin).host !== list.get("host")) throw new Refused("This request did not come from the site.", 403);
  await limit("change");
}

export type Me = { id: string; home_id: string; name: string; is_owner: boolean; seen_event: string; /** Their real account, when they are signed in to one. */ account: string | null };

export async function findMe() {
  // A client who is signed in always gets their own home, on any device.
  const account = await findAccount();
  const signedIn = { account: account && !account.sandbox_id ? account.id : null };
  if (account?.member_id) {
    const mine = await one<Omit<Me, "account">>(
      `update member m set active_at = now() from home h
       where m.id = $1 and h.id = m.home_id and h.expires_at > now()
       returning m.id, m.home_id, m.name, m.is_owner, m.seen_event`,
      [account.member_id],
    );
    if (mine) return { ...mine, ...signedIn };
  }
  const key = (await cookies()).get(COOKIE)?.value;
  if (!key) return;
  const guest = await one<Omit<Me, "account">>(
    `update member m set active_at = now() from home h
     where m.token_hash = $1 and h.id = m.home_id and h.expires_at > now()
     returning m.id, m.home_id, m.name, m.is_owner, m.seen_event`,
    [hash(key)],
  );
  return guest && { ...guest, ...signedIn };
}

export async function requireMe() {
  const me = await findMe();
  if (!me) throw new Refused("This demo home is no longer open. Reload the page to start a new one.", 401);
  return me;
}

async function remember(key: string) {
  (await cookies()).set(COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function forget() {
  (await cookies()).delete(COOKIE);
}

async function limitVisits() {
  const who = await visitor();
  await query("delete from visit where created_at < now() - interval '1 day'");
  await query("delete from home where expires_at < now()");
  const row = await one<{ mine: number; all: number }>(
    `select count(*) filter (where who = $1 and created_at > now() - interval '1 hour')::int as mine, count(*)::int as all from visit`,
    [who],
  );
  if (row && (row.mine >= 20 || row.all >= 3000)) throw new Refused("Too many new demo homes were opened just now. Try again in an hour.", 429);
  await query("insert into visit (who) values ($1)", [who]);
}

const sampleDeck: Deck = {
  title: "Your home, ready for the market",
  intro: "What buyers will love, what is worth fixing first, and what you could take home.",
  steps: ["Walk through together and agree on the repairs", "Photos in daylight, once the counters are clear", "Go live on a Thursday, open house on the weekend"],
  photos: [],
  advisor: "nina",
};

/** Opens a new demo home with a sample listing and two sample teammates. */
export async function openHome() {
  await limitVisits();
  const key = token();
  const opened = await transaction(async (db) => {
    const home = (
      await db.query(
        `insert into home (invite_token, deck_token, address, city, price, beds, baths, sqft, payoff, works, deck)
         values ($1, $2, '2841 Willow Creek Lane', 'Denver, CO 80238', 1250000, 4, 3.5, 3240, 610000, $3, $4) returning id`,
        [token(), token(), JSON.stringify([{ id: "door", cost: 2435 }, { id: "kitchen", cost: 28458 }]), JSON.stringify(sampleDeck)],
      )
    ).rows[0].id as string;
    const member = async (name: string, role: string, tokenHash: string | null, owner: boolean) =>
      (
        await db.query("insert into member (home_id, name, role, token_hash, is_owner) values ($1, $2, $3, $4, $5) returning id", [home, name, role, tokenHash, owner])
      ).rows[0].id as string;
    const me = await member("You", "", hash(key), true);
    const emma = await member("Emma", "Agent", null, false);
    const daniel = await member("Daniel", "Co-buyer", null, false);
    const rooms = [["Front", "front"], ["Living room", "living"], ["Kitchen", "kitchen"], ["Primary bedroom", "bedroom"], ["Patio", "patio"]];
    for (const [index, [room, file]] of rooms.entries())
      await db.query(
        "insert into photo (home_id, member_id, room, sample_url, shared, created_at) values ($1, $2, $3, $4, true, now() - interval '3 hours' + $5 * interval '1 second')",
        [home, emma, room, `/house/${file}.webp`, index],
      );
    const note = async (who: string, title: string, body: string, url: string, seconds: number, ago: string) =>
      (
        await db.query(
          `insert into note (home_id, member_id, title, body, sample_url, seconds, shared, created_at) values ($1, $2, $3, $4, $5, $6, true, now() - $7::interval) returning id`,
          [home, who, title, body, url, seconds, ago],
        )
      ).rows[0].id as string;
    const furnace = await note(daniel, "Furnace is from 2009", "The furnace sticker says 2009. Let’s ask the seller for the service record before we talk numbers.", "/voices/lukas-note.mp3", 7, "95 minutes");
    const kitchen = await note(emma, "Kitchen: keep the cabinets", "The cabinets are solid wood, so keep them. The counters are tired, though. Let’s get a quote before the second showing.", "/voices/elena-note.mp3", 7, "40 minutes");
    const event = (who: string, kind: string, text: string, ref: string | null, ago: string) =>
      db.query("insert into event (home_id, member_id, kind, text, ref, created_at) values ($1, $2, $3, $4, $5, now() - $6::interval)", [home, who, kind, text, ref, ago]);
    await event(emma, "photo", "added 5 photos", null, "3 hours");
    await event(daniel, "note", "Furnace is from 2009", furnace, "95 minutes");
    await event(emma, "note", "Kitchen: keep the cabinets", kitchen, "40 minutes");
    return { me, agent: emma };
  });
  await remember(key);
  return opened;
}

export async function joinHome(invite: string, name: string) {
  const home = await one<{ id: string; people: number }>(
    `select h.id, (select count(*)::int from member where home_id = h.id and role <> $2) as people from home h where invite_token = $1 and expires_at > now()`,
    [invite, REMOVED],
  );
  if (!home) throw new Refused("This invitation has expired. Ask for a new link.", 404);
  const me = await findMe();
  if (me?.home_id === home.id) return;
  if (home.people >= PEOPLE) throw new Refused("This demo home is full.", 409);
  const key = token();
  const member = await one<{ id: string }>("insert into member (home_id, name, role, token_hash) values ($1, $2, 'Teammate', $3) returning id", [home.id, name, hash(key)]);
  await addEvent(home.id, member!.id, "join", "joined the team");
  await remember(key);
}

export async function addEvent(home: string, member: string, kind: string, text: string, ref: string | null = null) {
  await query("insert into event (home_id, member_id, kind, text, ref) values ($1, $2, $3, $4, $5)", [home, member, kind, text, ref]);
  // The page shows the newest 60. Older ones go, so that nobody can fill the database with them.
  await query("delete from event where home_id = $1 and id <= (select id from event where home_id = $1 order by id desc offset 300 limit 1)", [home]);
}

/** A new invitation link; the old one stops working. */
export async function newInvite(home: string) {
  await query("update home set invite_token = $2 where id = $1", [home, token()]);
}

const photoUrl = (row: { id: string; sample_url: string | null }) => row.sample_url ?? `/api/photos/${row.id}`;

export async function readHome(me: Me): Promise<HomeState> {
  const [home, members, notes, photos, events, invited] = await Promise.all([
    one<Record<string, never>>("select *, baths::float8 as baths from home where id = $1", [me.home_id]),
    query<Omit<Member, "me">>(
      `select id, name, role, is_owner, token_hash is null as sample, exists (select 1 from client where agent_member_id = member.id) as agent, token_hash is not null and active_at > now() - interval '25 seconds' as online
       from member where home_id = $1 and role <> $2 order by is_owner desc, created_at`,
      [me.home_id, REMOVED],
    ),
    query<Omit<Note, "audio"> & { has_audio: boolean; sample_url: string | null }>(
      `select n.id, n.member_id, m.name as author, n.title, n.body, n.audio is not null as has_audio, n.sample_url, n.seconds, n.shared, n.member_id = $2 as mine, n.created_at
       from note n join member m on m.id = n.member_id where n.home_id = $1 and (n.shared or n.member_id = $2) order by n.created_at desc`,
      [me.home_id, me.id],
    ),
    query<Omit<Photo, "url"> & { sample_url: string | null }>(
      `select p.id, m.name as author, p.room, p.sample_url, p.shared, p.member_id = $2 as mine, p.created_at
       from photo p join member m on m.id = p.member_id where p.home_id = $1 and (p.shared or p.member_id = $2) order by p.created_at`,
      [me.home_id, me.id],
    ),
    query<Event>(
      `select e.id::int as id, m.name as author, (e.member_id = $2 and e.kind <> 'watch') as mine, e.kind, e.text, e.ref, e.created_at
       from event e join member m on m.id = e.member_id where e.home_id = $1 order by e.id desc limit 60`,
      [me.home_id, me.id],
    ),
    me.is_owner ? query<{ id: string; email: string }>("select id, email from home_invite where home_id = $1 and expires_at > now() order by created_at", [me.home_id]) : [],
  ]);
  const h = home as unknown as HomeState["property"] & {
    works: Work[]; deck: Deck; deck_published: boolean; deck_token: string; invite_token: string; expires_at: string;
  };
  return {
    property: { mode: h.mode, address: h.address, city: h.city, price: h.price, beds: h.beds, baths: h.baths, sqft: h.sqft, payoff: h.payoff, is_sample: h.is_sample },
    works: h.works,
    deck: { ...sampleDeck, ...h.deck },
    deckPublished: h.deck_published,
    deckToken: h.deck_token,
    inviteToken: h.invite_token,
    expires_at: h.expires_at,
    me: { id: me.id, name: me.name, is_owner: me.is_owner, seen: Number(me.seen_event), account: !!me.account },
    invited,
    members: members.map((member) => ({ ...member, me: member.id === me.id })),
    notes: notes.map(({ has_audio, sample_url, ...note }) => ({ ...note, audio: sample_url ?? (has_audio ? `/api/notes/${note.id}` : null) })),
    photos: photos.map(({ sample_url, ...photo }) => ({ ...photo, url: photoUrl({ id: photo.id, sample_url }) })),
    events,
  };
}

/** What a published presentation shows. Only photos that were shared or picked for it are included. */
export async function readDeck(deckToken: string) {
  const home = await one<Record<string, never>>(
    "select *, baths::float8 as baths from home where deck_token = $1 and deck_published and expires_at > now()",
    [deckToken],
  );
  if (!home) return;
  const h = home as unknown as HomeState["property"] & { id: string; works: Work[]; deck: Deck };
  const deck = { ...sampleDeck, ...h.deck };
  const rows = await query<{ id: string; room: string; sample_url: string | null }>("select id, room, sample_url from photo where home_id = $1 and shared order by created_at", [h.id]);
  const picked = deck.photos.map((id) => rows.find((row) => row.id === id)).filter((row) => row !== undefined);
  return {
    property: { mode: h.mode, address: h.address, city: h.city, price: h.price, beds: h.beds, baths: h.baths, sqft: h.sqft, payoff: h.payoff, is_sample: h.is_sample },
    works: h.works,
    deck,
    photos: (picked.length ? picked : rows).slice(0, 6).map((row) => ({ room: row.room, url: row.sample_url ?? `/api/photos/${row.id}?deck=${deckToken}` })),
  };
}

/** Keeps the whole demo well inside the database's size. */
export async function roomFor(home: string, bytes: number) {
  const row = await one<{ mine: number; items: number; all: number }>(
    `select (select coalesce(sum(octet_length(audio)), 0) from note where home_id = $1)::float8
          + (select coalesce(sum(octet_length(data)), 0) from photo where home_id = $1)::float8 as mine,
            (select count(*) from note where home_id = $1)::int + (select count(*) from photo where home_id = $1)::int as items,
            pg_database_size(current_database())::float8 as all`,
    [home],
  );
  if (row!.mine + bytes > 25e6) throw new Refused("This demo home is full (25 MB). Delete a photo or a recording first.", 413);
  if (row!.items >= 400) throw new Refused("This demo home has 400 notes and photos, which is the most it can hold. Delete some first.", 409);
  if (row!.all > 800e6) throw new Refused("The demo is at its storage limit today. Try again tomorrow.", 507);
}

/** Trimmed and shortened, without the invisible characters that break the database or turn text around. */
export const text = (value: unknown, max: number, fallback = "") => (typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max).toWellFormed() : "") || fallback;
export const isUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const uuid = (value: string) => {
  if (!isUuid(value)) throw new Refused("Not found.", 404);
  return value;
};
