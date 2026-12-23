import "server-only";
import { query } from "./db";
import { addEvent } from "./home";
import { money } from "./money";

/** Compares every open "tell me when" with today's rate and price. Each one is told once. */
export async function checkWatches(home: string | null = null) {
  const met = await query<{ member_id: string; home_id: string; kind: string; below: number; price: number; rate: number }>(
    `with latest as (select value from market_point where series = 'rate30' order by day desc limit 1)
     update watch w set met_at = now() from home h
     where h.id = w.home_id and h.expires_at > now() and w.met_at is null and ($1::uuid is null or w.home_id = $1)
       and ((w.kind = 'rate' and (select value from latest) <= w.below) or (w.kind = 'price' and h.price <= w.below))
     returning w.member_id, w.home_id, w.kind, w.below, h.price, (select value from latest) as rate`,
    [home],
  );
  for (const item of met)
    await addEvent(item.home_id, item.member_id, "watch", item.kind === "rate" ? `wanted a mortgage rate of ${item.below.toFixed(2)}% or lower. It’s ${item.rate.toFixed(2)}% now, so look again.` : `wanted a price of ${money(item.below)} or lower. It’s ${money(item.price)} now, so look again.`);
}
