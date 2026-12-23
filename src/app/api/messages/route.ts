import { readBody } from "@/lib/guard";
import { addEvent, ownPage, Refused, requireMe, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const message = text((await readBody(request)).text, 500);
    if (!message) throw new Refused("Write a message first.");
    await addEvent(me.home_id, me.id, "message", message);
  });
