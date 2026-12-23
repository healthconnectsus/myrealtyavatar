import "server-only";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type BinaryLike, type ScryptOptions } from "node:crypto";
import { cookies } from "next/headers";
import { one, query } from "./db";
import type { Role } from "./desk-types";
import { scramble, visitor } from "./guard";
import { Refused } from "./refused";
import { hashKey, SESSION } from "./session";

const scrypt = (password: BinaryLike, salt: BinaryLike, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCallback(password, salt, 32, options, (error, key) => (error ? reject(error) : resolve(key))));
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password: unknown) {
  if (typeof password !== "string" || password.length < 10) throw new Refused("Use at least 10 characters for the password.");
  if (password.length > 200) throw new Refused("That password is too long.");
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await scrypt(password, salt, COST)).toString("base64")}`;
}

async function matches(password: string, stored: string) {
  const [salt, key] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  return timingSafeEqual(await scrypt(password, salt, COST), key);
}
/** Checked when no account fits, so that a wrong address takes as long as a wrong password. */
const NOBODY = `${Buffer.alloc(16).toString("base64")}.${Buffer.alloc(32).toString("base64")}`;

/** Refuses when somebody does the same thing too often: one address, or whoever `who` names. */
export async function limit(kind: string, perHour: number, who?: string) {
  const key = who ? scramble(who) : await visitor();
  await query("delete from attempt where created_at < now() - interval '1 day'");
  await query("insert into attempt (kind, who) values ($1, $2)", [kind, key]);
  const row = await one<{ n: number }>("select count(*)::int as n from attempt where kind = $1 and who = $2 and created_at > now() - interval '1 hour'", [kind, key]);
  if (row!.n > perHour) throw new Refused("Too many tries. Wait an hour and try again.", 429);
}

/** Super admins can reach everything, so they sign in again every day. */
const hoursFor = (role: Role) => (role === "super" ? 12 : 14 * 24);

export async function startSession(account: string, role: Role) {
  const key = randomBytes(32).toString("base64url");
  await query("delete from session where expires_at < now()");
  await query("insert into session (token_hash, account_id, expires_at) values ($1, $2, now() + $3 * interval '1 hour')", [hashKey(key), account, hoursFor(role)]);
  (await cookies()).set(SESSION, key, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: hoursFor(role) * 3600 });
}

export async function endSession() {
  const jar = await cookies();
  const key = jar.get(SESSION)?.value;
  if (key) await query("delete from session where token_hash = $1", [hashKey(key)]);
  jar.delete(SESSION);
}

export async function signIn(email: string, password: string) {
  await limit("signin", 30);
  // The low limit is per address, so that a stranger cannot lock somebody out by guessing at their email.
  if (email) {
    await limit("signin-pair", 15, `${await visitor()} ${email.toLowerCase()}`);
    await limit("signin-email", 300, email.toLowerCase());
  }
  const found = await one<{ id: string; role: Role; pass_hash: string | null; open: boolean }>(
    `select a.id, a.role, a.pass_hash, a.status = 'active' and coalesce(g.status, 'active') = 'active' as open
     from account a left join agency g on g.id = a.agency_id where lower(a.email) = lower($1) and a.sandbox_id is null and a.email <> ''`,
    [email],
  );
  const right = await matches(password.slice(0, 200), found?.pass_hash ?? NOBODY);
  if (!found || !right) throw new Refused("That email and password don’t match.", 401);
  if (!found.open) throw new Refused("This account is paused. Ask the person who invited you.", 403);
  await startSession(found.id, found.role);
  return found.role;
}

/** Asks for the current password again, so that a borrowed session is not enough to take an account over. */
export async function confirmPassword(account: string, password: unknown) {
  await limit("confirm", 10, account);
  const row = await one<{ pass_hash: string | null }>("select pass_hash from account where id = $1", [account]);
  if (!(await matches(typeof password === "string" ? password.slice(0, 200) : "", row?.pass_hash ?? NOBODY))) throw new Refused("That isn’t your current password.", 403);
}

/** Makes a one-time link for choosing a password. Only its hash is kept. */
export async function inviteLink(account: string) {
  const key = randomBytes(24).toString("base64url");
  await query("update account set invite_hash = $2, invite_until = now() + interval '7 days' where id = $1", [account, hashKey(key)]);
  return `/welcome/${key}`;
}

export const findInvite = (key: string) =>
  one<{ id: string; role: Role; name: string; email: string; agency: string | null }>(
    `select a.id, a.role, a.name, a.email, g.name as agency from account a left join agency g on g.id = a.agency_id
     where a.invite_hash = $1 and a.invite_until > now() and a.status <> 'suspended' and a.sandbox_id is null`,
    [hashKey(key)],
  );

export const emailOk = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

export async function acceptInvite(key: string, name: string, email: string, password: unknown) {
  await limit("welcome", 30);
  const invite = await findInvite(key);
  if (!invite) throw new Refused("This link has expired or was already used. Ask for a new one.", 404);
  if (!name) throw new Refused("Add your name.");
  const address = invite.email || email;
  if (!emailOk(address)) throw new Refused("Check the email address.");
  const pass = await hashPassword(password);
  const taken = await one("select 1 as x from account where lower(email) = lower($1) and sandbox_id is null and id <> $2", [address, invite.id]);
  if (taken) throw new Refused("There is already an account with this email.", 409);
  const done = await one<{ id: string }>(
    "update account set name = $2, email = $3, pass_hash = $4, status = 'active', invite_hash = null, invite_until = null where id = $1 and invite_hash = $5 returning id",
    [invite.id, name, address, pass, hashKey(key)],
  );
  if (!done) throw new Refused("This link was already used.", 409);
  await query("delete from session where account_id = $1", [invite.id]);
  await query("update client set name = $2 where account_id = $1", [invite.id, name]);
  await startSession(invite.id, invite.role);
  return invite.role;
}
