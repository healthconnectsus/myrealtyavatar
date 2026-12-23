import { one } from "@/lib/db";
import { addEvent, ownPage, Refused, requireMe, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const message = text((await request.json()).text, 500);
    if (!message) throw new Refused("Write a message first.");
    const row = await one<{ count: number }>("select count(*)::int as count from event where home_id = $1", [me.home_id]);
    if (row!.count > 500) throw new Refused("This demo home has too many updates. Start a new one.", 409);
    await addEvent(me.home_id, me.id, "message", message);
  });
