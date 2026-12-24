import "server-only";
import { randomBytes } from "node:crypto";
import { emailOk, hashPassword, limit, signIn, startSession } from "./account";
import { one, query, transaction } from "./db";
import type { Role } from "./desk-types";
import { addEvent, PEOPLE, Refused, REMOVED, type Me } from "./home";
import { limitInvites, sendInvitation } from "./mail";
import { findAccount, hashKey } from "./session";

const newKey = () => randomBytes(24).toString("base64url");

/** Emails somebody a link to this home. Asking for the same address again sends a new link; the old one stops working. */
export async function inviteByEmail(me: Me, email: string) {
  if (!me.is_owner) throw new Refused("Only the person who opened this home can invite by email.", 403);
  if (!me.account) throw new Refused("Sign in to your account to invite people by email.", 403);
  if (!emailOk(email)) throw new Refused("Check the email address.");
  const row = await one<{ name: string; email: string; address: string; is_sample: boolean; there: boolean; taken: number }>(
    `select a.name, a.email, h.address, h.is_sample,
            exists (select 1 from account b left join client c on c.account_id = b.id left join member m on m.id = c.member_id
                    where lower(b.email) = lower($3) and b.sandbox_id is null and (b.id = a.id or m.home_id = h.id)) as there,
            (select count(*)::int from member where home_id = h.id and role <> $4)
              + (select count(*)::int from home_invite where home_id = h.id and expires_at > now() and lower(email) <> lower($3)) as taken
     from account a, home h where a.id = $1 and h.id = $2`,
    [me.account, me.home_id, email, REMOVED],
  );
  if (!row) throw new Refused("Your home file was deleted. Reload the page.", 409);
  if (row.there) throw new Refused("This person is already on your team.", 409);
  if (row.taken >= PEOPLE) throw new Refused(`A team can have ${PEOPLE} people, open invitations included.`, 409);
  await limitInvites(me.account, email);
  const key = newKey();
  const made = await one<{ id: string }>(
    `insert into home_invite (home_id, sent_by, email, token_hash) values ($1, $2, $3, $4)
     on conflict (home_id, lower(email)) do update set token_hash = excluded.token_hash, sent_by = excluded.sent_by, created_at = now(), expires_at = excluded.expires_at returning id`,
    [me.home_id, me.account, email, hashKey(key)],
  );
  const sent = await sendInvitation({
    to: email, from: row, path: `/register/${key}`, button: "Join the team",
    asks: `invited you to their team${row.is_sample ? "" : ` for ${row.address}`}`,
    gets: "On MyRealtyAvatar you’ll see the notes, photos and numbers they share about the home, and you can add your own. Choose a password and you’re in.",
  });
  if (sent) return;
  await query("delete from home_invite where id = $1 and token_hash = $2", [made!.id, hashKey(key)]);
  throw new Refused("The email couldn’t be sent. Copy the invitation link and send it yourself, or try again later.", 502);
}

type Found = { id: string; home_id: string; email: string; address: string; city: string; is_sample: boolean; from: string; account_id: string | null; ready: boolean };
export const findTeamInvite = (key: string) =>
  one<Found>(
    `select i.id, i.home_id, i.email, h.address, h.city, h.is_sample, s.name as from, a.id as account_id, a.pass_hash is not null as ready
     from home_invite i join home h on h.id = i.home_id join account s on s.id = i.sent_by
       left join account a on lower(a.email) = lower(i.email) and a.sandbox_id is null
     where i.token_hash = $1 and i.expires_at > now() and h.expires_at > now() and s.status = 'active'`,
    [hashKey(key)],
  );

/** Registers the person the email was sent to, or signs them in, and puts them on the team. */
export async function joinByEmail(key: string, name: string, password: unknown) {
  await limit("welcome", 30);
  const invite = await findTeamInvite(key);
  if (!invite) throw new Refused("This invitation has expired or was already used. Ask for a new one.", 404);
  if (invite.account_id && !invite.ready) throw new Refused("An agency invited you at this address too. Open that invitation first, then come back to this one.", 409);
  let pass = "";
  if (!invite.account_id) {
    if (!name) throw new Refused("Add your name.");
    pass = await hashPassword(password);
  } else if ((await findAccount())?.id !== invite.account_id) await signIn(invite.email, typeof password === "string" ? password : "");

  const joined = await transaction(async (db) => {
    // The home is locked, so that two people cannot take the last place, and the invitation goes, so that it works once.
    const home = (await db.query("select mode from home where id = $1 for update", [invite.home_id])).rows[0];
    const used = (await db.query("delete from home_invite where id = $1 and token_hash = $2 and expires_at > now() returning id", [invite.id, hashKey(key)])).rows[0];
    if (!home || !used) throw new Refused("This invitation was already used. Ask for a new one.", 409);
    const people = (await db.query("select count(*)::int as n from member where home_id = $1 and role <> $2", [invite.home_id, REMOVED])).rows[0].n as number;
    if (people >= PEOPLE) throw new Refused("This team is full.", 409);

    let account = invite.account_id;
    if (!account) {
      const made = (await db.query("insert into account (role, name, email, pass_hash, status) values ('user', $1, $2, $3, 'active') on conflict do nothing returning id", [name, invite.email, pass])).rows[0];
      if (!made) throw new Refused("There is already an account with this email. Reload the page to sign in.", 409);
      account = made.id as string;
    }
    const person = (await db.query("select name, role from account where id = $1", [account])).rows[0] as { name: string; role: Role };
    // An account has one home. An empty one gives way; one that was used, or that an agency can see into, stays.
    const own = (await db.query("select id, agency_id, member_id from client where account_id = $1 for update", [account])).rows[0];
    if (own?.agency_id) throw new Refused("Your account belongs to a home file with your agency, so it can’t join another home. Ask to be invited at a different email address.", 409);
    if (own?.member_id) {
      const empty = (
        await db.query(
          `delete from home h using member m where m.id = $1 and h.id = m.home_id and m.is_owner and h.is_sample
             and not exists (select 1 from member where home_id = h.id and id <> m.id) and not exists (select 1 from note where home_id = h.id) and not exists (select 1 from photo where home_id = h.id)
           returning h.id`,
          [own.member_id],
        )
      ).rows[0];
      if (!empty) throw new Refused("Your account already has a home of its own, and it can only have one. Ask to be invited at a different email address.", 409);
    }
    const member = (await db.query("insert into member (home_id, name, role, token_hash) values ($1, $2, 'Teammate', $3) returning id", [invite.home_id, person.name.slice(0, 40), hashKey(newKey())])).rows[0].id as string;
    if (own) await db.query("update client set member_id = $2, side = $3 where id = $1", [own.id, member, home.mode]);
    else await db.query("insert into client (account_id, member_id, name, side) values ($1, $2, $3, $4)", [account, member, person.name, home.mode]);
    return { account, member, role: person.role };
  });
  await addEvent(invite.home_id, joined.member, "join", "joined the team");
  if (!invite.account_id) await startSession(joined.account, joined.role);
}
