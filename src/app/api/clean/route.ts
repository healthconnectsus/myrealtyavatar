import { query } from "@/lib/db";
import { route } from "@/lib/home";
import { readMarket } from "@/lib/market-data";
import { checkWatches } from "@/lib/watch";

/** Runs once a day (vercel.json). It removes what has expired and checks the "tell me when" lines against new figures, so it does no harm if somebody else calls it. */
export const GET = () =>
  route(async () => {
    await query("delete from home where expires_at < now()");
    await query("delete from visit where created_at < now() - interval '1 day'");
    await query("delete from sandbox where expires_at < now()");
    await query("delete from home_invite where expires_at < now()");
    await query("delete from session where expires_at < now()");
    await query("delete from attempt where created_at < now() - interval '1 day'");
    await query("delete from hit where since < now() - interval '1 day'");
    await readMarket("US"); // brings in new figures when they are due
    await checkWatches();
  });
