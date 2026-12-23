import { one } from "@/lib/db";
import { readBody } from "@/lib/guard";
import { addEvent, ownPage, Refused, requireMe, route, text, uuid } from "@/lib/home";

type Context = { params: Promise<{ id: string }> };

export const GET = (request: Request, { params }: Context) =>
  route(async () => {
    const id = uuid((await params).id);
    const deck = new URL(request.url).searchParams.get("deck");
    let photo: { data: Buffer; mime: string } | undefined;
    if (deck)
      photo = await one("select p.data, p.mime from photo p join home h on h.id = p.home_id where p.id = $1 and p.shared and h.deck_token = $2 and h.deck_published and h.expires_at > now()", [id, deck]);
    else {
      const me = await requireMe();
      photo = await one("select data, mime from photo where id = $1 and home_id = $2 and (shared or member_id = $3)", [id, me.home_id, me.id]);
    }
    if (!photo?.data) throw new Refused("Not found.", 404);
    return new Response(new Uint8Array(photo.data), { headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=3600" } });
  });

export const PATCH = (request: Request, { params }: Context) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const body = await readBody(request);
    const id = uuid((await params).id);
    if (typeof body.room === "string") await one("update photo set room = $3 where id = $1 and home_id = $2 and (shared or member_id = $4)", [id, me.home_id, text(body.room, 40), me.id]);
    if (typeof body.shared === "boolean") {
      const changed = await one<{ room: string }>("update photo set shared = $3 where id = $1 and member_id = $2 and shared <> $3 returning room", [id, me.id, body.shared]);
      if (changed && body.shared) await addEvent(me.home_id, me.id, "photo", `shared a photo${changed.room ? ` of the ${changed.room.toLowerCase()}` : ""}`);
    }
  });

export const DELETE = (_: Request, { params }: Context) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const gone = await one("delete from photo where id = $1 and home_id = $2 and (member_id = $3 or $4) returning id", [uuid((await params).id), me.home_id, me.id, me.is_owner]);
    if (!gone) throw new Refused("You can only delete your own photos.", 403);
  });
