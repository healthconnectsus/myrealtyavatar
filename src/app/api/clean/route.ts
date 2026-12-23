import { query } from "@/lib/db";
import { route } from "@/lib/home";

/** Runs once a day (vercel.json). It only removes what has already expired, so it does no harm if somebody else calls it. */
export const GET = () =>
  route(async () => {
    await query("delete from home where expires_at < now()");
    await query("delete from visit where created_at < now() - interval '1 day'");
    await query("delete from sandbox where expires_at < now()");
    await query("delete from session where expires_at < now()");
    await query("delete from attempt where created_at < now() - interval '1 day'");
    await query("delete from hit where since < now() - interval '1 day'");
  });
