import { query } from "@/lib/db";
import { ownPage, requireMe, route } from "@/lib/home";

export const POST = () =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    await query("update member set seen_event = coalesce((select max(id) from event where home_id = $2), 0) where id = $1", [me.id, me.home_id]);
  });
