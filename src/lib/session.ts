import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { one } from "./db";
import type { Role } from "./desk-types";

export const SESSION = "mra_session";
export const hashKey = (text: string) => createHash("sha256").update(text).digest("hex");

export type Account = {
  id: string; sandbox_id: string | null; agency_id: string | null; role: Role; name: string; email: string; photo: string | null; member_id: string | null;
};

/** The signed-in account. Suspended people and paused agencies are signed out by this check. */
export async function findAccount() {
  const key = (await cookies()).get(SESSION)?.value;
  if (!key) return;
  return one<Account>(
    `update account a set seen_at = now()
     from session s, account b
       left join agency g on g.id = b.agency_id
       left join sandbox x on x.id = b.sandbox_id
       left join client c on c.account_id = b.id
     where s.token_hash = $1 and s.expires_at > now() and a.id = s.account_id and b.id = a.id and a.status = 'active'
       and (g.id is null or g.status = 'active') and (x.id is null or x.expires_at > now())
     returning a.id, a.sandbox_id, a.agency_id, a.role, a.name, a.email, a.photo, c.member_id`,
    [hashKey(key)],
  );
}

export const sessionHash = async () => hashKey((await cookies()).get(SESSION)?.value ?? "");
